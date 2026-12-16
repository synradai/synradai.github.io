-- Safe Intelligence beta — Phase 2: location QR codes and guided checks.
-- Apply on the beta project only (rocobdfuvaecrkzsxqub).
-- Do not apply this to any other project.
--
-- A location code is a qr_codes row with target_type 'location'. It goes on a
-- place (crib room, store, work area), not on gear. target_id holds the kind
-- and the checks offered there, e.g. 'store:store-check,take5'.
-- Submissions from a location code are filed by the submit-form edge function
-- like form codes.

alter table public.qr_codes drop constraint if exists qr_codes_target_type_check;
alter table public.qr_codes add constraint qr_codes_target_type_check
  check (target_type in ('form', 'location', 'register', 'vehicle', 'document'));

comment on table public.qr_codes is
  'Generic site QR code. form and location are live. register, vehicle, and document are reserved so later modules can reuse this table.';

create or replace function public.form_submissions_stamp()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Submissions are filed through the form code';
  end if;
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.org_id := old.org_id;
    new.site_id := old.site_id;
    new.qr_id := old.qr_id;
    new.form_id := old.form_id;
    new.form_version := old.form_version;
    new.form_title := old.form_title;
    new.area_label := old.area_label;
    new.person_name := old.person_name;
    new.company := old.company;
    new.role := old.role;
    new.answers := old.answers;
    new.failed := old.failed;
    new.stopped := old.stopped;
    new.created_at := old.created_at;
    return new;
  end if;
  if new.org_id is null or new.site_id is null or new.qr_id is null then
    raise exception 'Submission is missing its code';
  end if;
  if not exists (
    select 1 from public.qr_codes q
    where q.id = new.qr_id
      and q.org_id = new.org_id
      and q.site_id = new.site_id
      and q.active
      and q.target_type in ('form', 'location')
  ) then
    raise exception 'QR code is not an active form';
  end if;
  new.person_name := left(btrim(coalesce(new.person_name, '')), 160);
  if new.person_name = '' then
    raise exception 'Add your name';
  end if;
  new.company := left(btrim(coalesce(new.company, '')), 160);
  new.role := left(btrim(coalesce(new.role, '')), 160);
  new.form_id := left(btrim(coalesce(new.form_id, '')), 80);
  new.form_title := left(btrim(coalesce(new.form_title, '')), 160);
  new.area_label := left(btrim(coalesce(new.area_label, '')), 160);
  new.created_at := coalesce(new.created_at, now());
  if new.answers is null then
    new.answers := '{}'::jsonb;
  end if;
  if new.failed is null then
    new.failed := '[]'::jsonb;
  end if;
  if new.stopped is null then
    new.stopped := false;
  end if;
  return new;
end;
$$;

revoke all on function public.form_submissions_stamp() from public, anon, authenticated;
grant execute on function public.form_submissions_stamp() to service_role;
