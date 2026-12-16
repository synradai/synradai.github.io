// Safe Intelligence beta — open and file a QR form with no login.
// Deploy to the beta project only (ref rocobdfuvaecrkzsxqub).
// This function refuses to run if SUPABASE_URL contains the live ref.
//
// Gateway verify_jwt is off (supabase/config.toml). Workers have no session.
// The service role is used only after the QR token is checked. The response
// never includes other submissions, other tokens, or a supervisor email.
//
// A failed critical check (yes/no/NA answer "no") files an action for the
// site supervisor. emailHook stays "pending".
// When RESEND_API_KEY and RESEND_FROM are set, a later version can email
// the supervisor. This version does not call Resend and does not use the
// signup mailer.
//
// Keep the default forms in step with beta/lib/qrForms.js.

import { createClient } from "jsr:@supabase/supabase-js@2";

const LIVE_PROJECT_REF = "rgkiagqexoafmtxhrlqo";
const HOUR_LIMIT = 20;
const MAX_BODY = 1_500_000;
const MAX_DATA_URL = 400_000;

const DEFAULT_ORIGINS = [
  "https://synradai.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
  "http://localhost:4174",
  "http://127.0.0.1:4174",
];

const ynna = (id: string, label: string) => ({
  id,
  type: "ynna",
  label,
  required: true,
  critical: true,
  help: "",
  options: [] as string[],
});

const textQ = (id: string, label: string, required: boolean) => ({
  id,
  type: "text",
  label,
  required,
  critical: false,
  help: "",
  options: [] as string[],
});

const DEFAULT_FORMS = [
  {
    id: "take5",
    title: "Take 5",
    questions: [
      textQ("task", "What is the task?", true),
      ynna("stopped", "I stopped and thought about this task"),
      ynna("ppe", "I have the right equipment and PPE"),
      ynna("hazards", "Hazards are controlled"),
      ynna("emergency", "I know the emergency response"),
      ynna("safe", "It is safe to start"),
      textQ("notes", "Notes", false),
      { id: "photo", type: "photo", label: "Photo", required: false, critical: false, help: "", options: [] },
      { id: "sign", type: "signature", label: "Signature", required: true, critical: false, help: "", options: [] },
    ],
  },
  {
    id: "jha",
    title: "JHA",
    questions: [
      textQ("job", "Job or task", true),
      textQ("steps", "Steps and hazards", true),
      ynna("controls", "Controls are in place"),
      ynna("briefed", "People are briefed"),
      ynna("permits", "Permits are in place if this work needs them"),
      ynna("residual", "Residual risk is acceptable"),
      { id: "sign", type: "signature", label: "Signature", required: true, critical: false, help: "", options: [] },
    ],
  },
  {
    id: "prestart",
    title: "Vehicle and plant prestart",
    questions: [
      textQ("asset", "Vehicle or plant", true),
      {
        id: "km",
        type: "number",
        label: "Odometer (km)",
        required: false,
        critical: false,
        help: "Enter kilometres, engine hours, or both.",
        options: [] as string[],
      },
      { id: "hours", type: "number", label: "Engine hours", required: false, critical: false, help: "", options: [] },
      ynna("fluids", "Fluids and leaks are ok"),
      ynna("tyres", "Tyres or tracks are ok"),
      ynna("lights", "Lights and warnings are ok"),
      ynna("guards", "Guards are in place"),
      ynna("brakes", "Brakes are ok"),
      textQ("defects", "Defect notes", false),
      { id: "defect-photo", type: "photo", label: "Defect photo", required: false, critical: false, help: "", options: [] },
      { id: "sign", type: "signature", label: "Signature", required: true, critical: false, help: "", options: [] },
    ],
  },
];

const step = (id: string, label: string, help = "") => ({
  id,
  type: "ynna",
  label,
  required: true,
  critical: true,
  help,
  options: [] as string[],
});

// Phase 2 guided checks. Keep in step with beta/lib/locations.js.
const GUIDED_CHECKS = [
  {
    id: "crib-room-check",
    title: "Crib room check",
    guided: true,
    questions: [
      step("extinguisher", "Fire extinguisher is in place and tagged in date", "Check the tag date and the gauge is in the green."),
      step("first-aid", "First aid kit is stocked and in date"),
      step("water", "Drinking water and eyewash are clean and working"),
      step("exits", "Exits and walkways are clear"),
      step("leads", "Leads and RCD are tagged in date", "Look for damaged cords or missing tags."),
      step("clean", "Room is clean and food is stored properly"),
      step("emergency", "Emergency numbers and muster point are on the wall"),
    ],
  },
  {
    id: "store-check",
    title: "Store check",
    guided: true,
    questions: [
      step("harness-tags", "Harnesses and lanyards carry this quarter's tag colour", "Wrong colour means it cannot be used until it is re-tagged."),
      step("oos", "Out-of-service gear is separated and tagged", "Black and yellow tag, away from serviceable gear."),
      step("extinguisher", "Fire extinguisher is tagged in date"),
      step("shelving", "Shelving is secure and heavy items are low"),
      step("spill", "Spill kit is stocked"),
      step("walkways", "Walkways and the door are clear"),
    ],
  },
  {
    id: "work-area-check",
    title: "Work area check",
    guided: true,
    questions: [
      step("barricade", "Area is barricaded and signed"),
      step("ground", "Ground is firm and level for the work"),
      step("overhead", "Overhead hazards are controlled", "Powerlines, falling objects, other crews working above."),
      step("scaf-tag", "Scaffold tag is green and in date", "If there is no scaffold here, pick N/A."),
      step("access", "Access and exit are clear"),
      step("housekeeping", "Housekeeping is ok"),
      step("weather", "Weather is ok to work", "Wind, heat, lightning, rain."),
    ],
  },
];

const LOCATION_KINDS = ["crib", "store", "work", "other"];

function parseLocation(targetId: string) {
  const text = String(targetId || "");
  const at = text.indexOf(":");
  const kind = at > 0 ? text.slice(0, at) : "other";
  const checkIds = (at > 0 ? text.slice(at + 1) : text).split(",").map((id) => id.trim()).filter(Boolean);
  return { kind: LOCATION_KINDS.includes(kind) ? kind : "other", checkIds };
}

type Question = {
  id: string;
  type: string;
  label: string;
  required: boolean;
  critical: boolean;
  help: string;
  options: string[];
};

type FormDef = { id: string; title: string; guided?: boolean; questions: Question[] };

function withGuided(forms: FormDef[]): FormDef[] {
  const ids = new Set(forms.map((form) => form.id));
  return [...forms, ...(GUIDED_CHECKS as FormDef[]).filter((form) => !ids.has(form.id))];
}

function allowedOrigins() {
  const extra = (Deno.env.get("BETA_ALLOWED_ORIGINS") || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return [...DEFAULT_ORIGINS, ...extra];
}

function corsHeaders(req: Request) {
  const origin = req.headers.get("Origin") ?? "";
  const allowed = allowedOrigins();
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0],
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function clientApiKey() {
  const legacy = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (legacy) return legacy;
  const raw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "";
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed.default || Object.values(parsed).find(Boolean) || "";
  } catch {
    return raw.startsWith("sb_publishable_") ? raw : "";
  }
}

function perthToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Perth",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function cleanForms(value: unknown): FormDef[] {
  if (!Array.isArray(value)) return withGuided(DEFAULT_FORMS);
  const forms: FormDef[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = String(row.id || "").trim();
    const title = String(row.title || "").trim();
    if (!id || !title || !Array.isArray(row.questions)) continue;
    const questions: Question[] = [];
    for (const raw of row.questions) {
      if (!raw || typeof raw !== "object") continue;
      const question = raw as Record<string, unknown>;
      const qid = String(question.id || "").trim();
      const label = String(question.label || "").trim();
      const type = String(question.type || "text");
      if (!qid || !label) continue;
      if (!["ynna", "text", "number", "photo", "signature", "dropdown"].includes(type)) continue;
      const options = Array.isArray(question.options)
        ? question.options.map((option) => String(option || "").trim()).filter(Boolean)
        : [];
      questions.push({
        id: qid,
        type,
        label,
        required: Boolean(question.required),
        critical: type === "ynna" && Boolean(question.critical),
        help: String(question.help || ""),
        options,
      });
    }
    if (questions.length) forms.push(row.guided ? { id, title, guided: true, questions } : { id, title, questions });
  }
  return withGuided(forms.length ? forms : DEFAULT_FORMS);
}

function assess(form: FormDef, answers: Record<string, unknown>, personName: string) {
  const errors: string[] = [];
  if (!personName.trim()) errors.push("Add your name.");
  const failed: { id: string; label: string }[] = [];
  for (const question of form.questions) {
    const value = answers[question.id];
    const empty = value == null || value === "";
    if (question.type === "ynna") {
      const picked = value === "yes" || value === "no" || value === "na";
      if (question.required && !picked) errors.push(`${question.label} needs an answer.`);
      if (question.critical && value === "no") failed.push({ id: question.id, label: question.label });
    } else if (question.type === "dropdown") {
      const picked = typeof value === "string" && question.options.includes(value);
      if (!empty && !picked) errors.push(`${question.label} is not one of the options.`);
      if (question.required && !picked) errors.push(`${question.label} needs an answer.`);
    } else if (question.type === "number") {
      if (!empty && Number.isNaN(Number(value))) errors.push(`${question.label} needs a number.`);
      if (question.required && empty) errors.push(`${question.label} needs an answer.`);
    } else if (question.required && empty) {
      errors.push(`${question.label} needs an answer.`);
    }
  }
  return { errors, failed, stopped: failed.length > 0 };
}

// Guided run: the job stops at the failed step, so later steps are not asked.
function assessGuided(form: FormDef, answers: Record<string, unknown>, personName: string, stopAt: string) {
  const errors: string[] = [];
  if (!personName.trim()) errors.push("Add your name.");
  const stopIndex = stopAt ? form.questions.findIndex((question) => question.id === stopAt) : -1;
  if (stopAt && stopIndex < 0) errors.push("That check item is not on this check.");
  const asked = stopIndex >= 0 ? form.questions.slice(0, stopIndex + 1) : form.questions;
  const failed: { id: string; label: string }[] = [];
  for (const question of asked) {
    const value = answers[question.id];
    if (question.type === "ynna") {
      const picked = value === "yes" || value === "no" || value === "na";
      if (question.required && !picked) errors.push(`${question.label} needs an answer.`);
      if (value === "no") failed.push({ id: question.id, label: question.label });
    } else if (question.required && (value == null || value === "")) {
      errors.push(`${question.label} needs an answer.`);
    }
  }
  if (stopIndex >= 0 && !failed.some((item) => item.id === stopAt)) errors.push("The job only stops on a failed item.");
  return { errors, failed, stopped: failed.length > 0, asked: asked.length };
}

function perthNowLocal() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Perth",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

function dataUrlBytes(value: string) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=\s]+)$/i.exec(value);
  if (!match) return null;
  const binary = atob(match[2].replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return { bytes, contentType: match[1].toLowerCase() };
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "content-type": "application/json" },
    });

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "Send a POST request." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!supabaseUrl || !serviceKey) return json({ ok: false, error: "Form filing is not configured." }, 500);
  if (supabaseUrl.includes(LIVE_PROJECT_REF)) return json({ ok: false, error: "Refusing the live project." }, 500);

  const apiKey = clientApiKey();
  const sentKey = req.headers.get("apikey") || "";
  if (!apiKey || sentKey !== apiKey) return json({ ok: false, error: "This form is not available." }, 401);

  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ ok: false, error: "That form is too large." }, 413);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, error: "That form could not be read." }, 400);
  }

  const token = String(body.token || "");
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return json({ ok: false, error: "This code is not valid." }, 404);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: code } = await admin
    .from("qr_codes")
    .select("id, org_id, site_id, target_type, target_id, label, active")
    .eq("token", token)
    .maybeSingle();

  if (!code || !code.active) return json({ ok: false, error: "This code is not valid." }, 404);
  if (code.target_type !== "form" && code.target_type !== "location") {
    return json({ ok: false, error: "This code is not a form yet." }, 404);
  }

  const { data: site } = await admin
    .from("sites")
    .select("id, name, client_name, logo_path, ruleset, supervisor_id")
    .eq("id", code.site_id)
    .maybeSingle();
  if (!site) return json({ ok: false, error: "This code is not valid." }, 404);

  const { data: config } = await admin
    .from("app_config")
    .select("value, version")
    .eq("org_id", code.org_id)
    .eq("key", "qr_forms")
    .maybeSingle();
  const forms = cleanForms(config?.value);
  const version = Number(config?.version || 0);
  const isLocation = code.target_type === "location";
  const location = isLocation ? parseLocation(code.target_id) : null;
  const offered = location
    ? location.checkIds.map((id) => forms.find((item) => item.id === id)).filter((item): item is FormDef => Boolean(item))
    : [];
  if (isLocation && !offered.length) return json({ ok: false, error: "This location has no checks yet." }, 404);

  const logo = async () => {
    if (!site.logo_path) return "";
    const signed = await admin.storage.from("site-logos").createSignedUrl(site.logo_path, 3600);
    return signed.data?.signedUrl || "";
  };

  if (isLocation && body.op === "open") {
    return json({
      ok: true,
      targetType: "location",
      label: code.label || "",
      kind: location?.kind || "other",
      siteName: site.name || "",
      clientName: site.client_name || "",
      logoUrl: await logo(),
      version,
      checks: offered.map((item) => ({ id: item.id, title: item.title, guided: Boolean(item.guided), version, questions: item.questions })),
    });
  }

  const form = isLocation
    ? offered.find((item) => item.id === String(body.formId || ""))
    : forms.find((item) => item.id === code.target_id);
  if (!form) return json({ ok: false, error: "This form is no longer available." }, 404);

  if (body.op === "open") {
    const logoUrl = await logo();
    return json({
      ok: true,
      targetType: "form",
      label: code.label || "",
      siteName: site.name || "",
      clientName: site.client_name || "",
      logoUrl,
      form: { id: form.id, title: form.title, guided: Boolean(form.guided), version, questions: form.questions },
    });
  }

  if (body.op !== "submit") return json({ ok: false, error: "Unknown request." }, 400);

  const personName = String(body.personName || "").trim().slice(0, 160);
  const company = String(body.company || "").trim().slice(0, 160);
  const role = String(body.role || "").trim().slice(0, 160);
  const incoming = body.answers && typeof body.answers === "object" ? body.answers as Record<string, unknown> : {};
  const flat: Record<string, unknown> = {};
  for (const question of form.questions) {
    const value = incoming[question.id];
    if (typeof value === "string" && value.startsWith("data:") && value.length > MAX_DATA_URL) {
      return json({ ok: false, error: "A photo on this form is too large." }, 413);
    }
    flat[question.id] = typeof value === "string" ? value : value == null ? "" : String(value);
  }

  const guided = Boolean(form.guided);
  const stopAt = guided ? String(body.stopAt || "").slice(0, 80) : "";
  const result = guided ? assessGuided(form, flat, personName, stopAt) : assess(form, flat, personName);
  const rawNotes = guided && body.itemNotes && typeof body.itemNotes === "object" ? body.itemNotes as Record<string, unknown> : {};
  const rawPhotos = guided && body.itemPhotos && typeof body.itemPhotos === "object" ? body.itemPhotos as Record<string, unknown> : {};
  for (const value of Object.values(rawPhotos)) {
    if (typeof value === "string" && value.length > MAX_DATA_URL) {
      return json({ ok: false, error: "A photo on this check is too large." }, 413);
    }
  }
  if (result.errors.length) return json({ ok: false, error: result.errors[0] }, 400);

  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from("form_submissions")
    .select("id", { count: "exact", head: true })
    .eq("qr_id", code.id)
    .gte("created_at", since);
  if ((count || 0) >= HOUR_LIMIT) {
    return json({ ok: false, error: "Too many forms from this code in the last hour." }, 429);
  }

  const submissionId = crypto.randomUUID();
  const snapshot: Record<string, unknown> = {};
  for (const question of form.questions) {
    let stored: unknown = flat[question.id] ?? "";
    if ((question.type === "photo" || question.type === "signature") && typeof stored === "string" && stored.startsWith("data:")) {
      const parsed = dataUrlBytes(stored);
      if (!parsed) return json({ ok: false, error: "A photo on this form could not be read." }, 400);
      const path = `${code.org_id}/${submissionId}/${question.id}`;
      const uploaded = await admin.storage.from("form-evidence").upload(path, parsed.bytes, {
        contentType: parsed.contentType,
        upsert: false,
      });
      if (uploaded.error) return json({ ok: false, error: "A photo could not be stored." }, 500);
      stored = { path, contentType: parsed.contentType };
    } else if (typeof stored === "string") {
      stored = stored.slice(0, 4000);
    }
    const entry: Record<string, unknown> = { id: question.id, label: question.label, type: question.type, value: stored };
    if (guided) {
      entry.style = "check";
      const note = rawNotes[question.id];
      if (typeof note === "string" && note.trim()) entry.note = note.trim().slice(0, 1000);
      const photo = rawPhotos[question.id];
      if (typeof photo === "string" && photo.startsWith("data:")) {
        const parsed = dataUrlBytes(photo);
        if (!parsed) return json({ ok: false, error: "A photo on this check could not be read." }, 400);
        const path = `${code.org_id}/${submissionId}/${question.id}-photo`;
        const uploaded = await admin.storage.from("form-evidence").upload(path, parsed.bytes, {
          contentType: parsed.contentType,
          upsert: false,
        });
        if (uploaded.error) return json({ ok: false, error: "A photo could not be stored." }, 500);
        entry.photo = { path, contentType: parsed.contentType };
      }
    }
    snapshot[question.id] = entry;
  }

  const inserted = await admin.from("form_submissions").insert({
    id: submissionId,
    org_id: code.org_id,
    site_id: code.site_id,
    qr_id: code.id,
    form_id: form.id,
    form_version: version,
    form_title: form.title,
    area_label: code.label || "",
    person_name: personName,
    company,
    role,
    answers: snapshot,
    failed: result.failed,
    stopped: result.stopped,
  }).select("id").single();
  if (inserted.error) return json({ ok: false, error: "The form could not be filed." }, 500);

  let actionId: string | null = null;
  if (result.stopped) {
    let userId = "";
    let ownerId = "";
    let ownerName = "Site supervisor";
    if (site.supervisor_id) {
      const supervisor = await admin
        .from("profiles")
        .select("id, full_name, org_id")
        .eq("id", site.supervisor_id)
        .maybeSingle();
      if (supervisor.data && supervisor.data.org_id === code.org_id) {
        userId = supervisor.data.id;
        ownerId = supervisor.data.id;
        ownerName = supervisor.data.full_name || "Site supervisor";
      }
    }
    if (!userId) {
      const admins = await admin
        .from("profiles")
        .select("id, full_name")
        .eq("org_id", code.org_id)
        .eq("role", "admin")
        .limit(1);
      const first = admins.data?.[0];
      if (first) {
        userId = first.id;
        if (!ownerId) ownerName = first.full_name || ownerName;
      }
    }
    if (userId) {
      actionId = `stop-${submissionId}`;
      const now = new Date().toISOString();
      const failedLabels = result.failed.map((item) => item.label).join("; ");
      const whenLocal = perthNowLocal();
      const firstFailed = result.failed[0]?.id || "";
      const failedEntry = (snapshot[firstFailed] || {}) as Record<string, unknown>;
      const failedNote = typeof failedEntry.note === "string" ? failedEntry.note : "";
      const failedPhoto = (failedEntry.photo as { path?: string } | undefined)?.path || "";
      const where = code.label || site.name || "site";
      const note = guided
        ? `${personName}${company ? ` (${company})` : ""} failed "${failedLabels}" at ${where}, ${whenLocal.replace("T", " ")} Perth time.${failedNote ? ` Note: ${failedNote}` : ""}${failedPhoto ? " Photo attached to the check." : ""}`
        : `${personName} stopped on: ${failedLabels}`;
      const payload = {
        id: actionId,
        kind: "action",
        source: "qr",
        createdAt: now,
        updatedAt: now,
        ruleset: site.ruleset || "general",
        severity: null,
        path: null,
        status: "open",
        siteId: code.site_id,
        fields: {
          title: `Stop the job — ${form.title} — ${code.label || "site"}`,
          owner: ownerName,
          ownerId,
          due: perthToday(),
          note,
          occurredAt: whenLocal,
          emailHook: "pending",
          location: where,
          item: failedLabels,
          checkedBy: personName,
          checkTitle: form.title,
          submissionId,
          photoPath: failedPhoto,
          stopTheJob: true,
        },
        links: [{ id: submissionId, kind: "form_submission" }],
        flags: [],
        correctiveActions: [],
        closeOut: null,
        fiveWhys: null,
        icam: false,
        icamReasons: [],
      };
      const action = await admin.from("hse_records").insert({
        id: actionId,
        org_id: code.org_id,
        user_id: userId,
        site_id: code.site_id,
        kind: "action",
        payload,
        updated_at: now,
      });
      if (action.error) {
        actionId = null;
      } else {
        await admin.from("form_submissions").update({ action_id: actionId }).eq("id", submissionId);
      }
    }
  }

  return json({
    ok: true,
    stopped: result.stopped,
    failed: result.failed,
    actionId,
  });
});
