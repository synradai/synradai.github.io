// Phase 2: location QR codes and guided checks.
//
// A location code is a qr_codes row with target_type 'location'. The QR goes
// on a place (crib room, store, work area), never on a piece of gear.
// target_id holds the kind and the checks offered there, for example
// "store:store-check,take5". The code is fixed once printed; to offer other
// checks, print a new sticker and deactivate the old one.
//
// Guided checks are QR forms with guided: true. Each item is a critical
// pass / fail / N/A step. A Fail stops the job straight away and raises a
// supervisor action. Keep GUIDED_CHECKS in step with
// supabase/functions/submit-form/index.ts.

import { quarterTag } from './tagging.js'

export const LOCATION_KINDS = [
  { id: 'crib', label: 'Crib room' },
  { id: 'store', label: 'Store' },
  { id: 'work', label: 'Work area' },
  { id: 'other', label: 'Other area' },
]

const step = (id, label, help = '') => ({ id, type: 'ynna', label, required: true, critical: true, help, options: [] })

export const GUIDED_CHECKS = [
  {
    id: 'crib-room-check',
    title: 'Crib room check',
    guided: true,
    questions: [
      step('extinguisher', 'Fire extinguisher is in place and tagged in date', 'Check the tag date and the gauge is in the green.'),
      step('first-aid', 'First aid kit is stocked and in date'),
      step('water', 'Drinking water and eyewash are clean and working'),
      step('exits', 'Exits and walkways are clear'),
      step('leads', 'Leads and RCD are tagged in date', 'Look for damaged cords or missing tags.'),
      step('clean', 'Room is clean and food is stored properly'),
      step('emergency', 'Emergency numbers and muster point are on the wall'),
    ],
  },
  {
    id: 'store-check',
    title: 'Store check',
    guided: true,
    questions: [
      step('harness-tags', 'Harnesses and lanyards carry this quarter\'s tag colour', 'Wrong colour means it cannot be used until it is re-tagged.'),
      step('oos', 'Out-of-service gear is separated and tagged', 'Black and yellow tag, away from serviceable gear.'),
      step('extinguisher', 'Fire extinguisher is tagged in date'),
      step('shelving', 'Shelving is secure and heavy items are low'),
      step('spill', 'Spill kit is stocked'),
      step('walkways', 'Walkways and the door are clear'),
    ],
  },
  {
    id: 'work-area-check',
    title: 'Work area check',
    guided: true,
    questions: [
      step('barricade', 'Area is barricaded and signed'),
      step('ground', 'Ground is firm and level for the work'),
      step('overhead', 'Overhead hazards are controlled', 'Powerlines, falling objects, other crews working above.'),
      step('scaf-tag', 'Scaffold tag is green and in date', 'If there is no scaffold here, pick N/A.'),
      step('access', 'Access and exit are clear'),
      step('housekeeping', 'Housekeeping is ok'),
      step('weather', 'Weather is ok to work', 'Wind, heat, lightning, rain.'),
    ],
  },
]

export const DEFAULT_LOCATION_CHECKS = {
  crib: ['crib-room-check'],
  store: ['store-check'],
  work: ['work-area-check', 'take5'],
  other: ['take5'],
}

export function kindLabel(kind) {
  return LOCATION_KINDS.find((item) => item.id === kind)?.label || 'Area'
}

export function encodeLocation(kind, checkIds) {
  const safeKind = LOCATION_KINDS.some((item) => item.id === kind) ? kind : 'other'
  const ids = [...new Set((checkIds || []).map((id) => String(id || '').trim()).filter((id) => /^[a-z0-9-]{1,40}$/.test(id)))]
  if (!ids.length) throw new Error('Pick at least one check for this location.')
  const value = safeKind + ':' + ids.join(',')
  if (value.length > 160) throw new Error('Too many checks on one location.')
  return value
}

export function parseLocation(targetId) {
  const text = String(targetId || '')
  const at = text.indexOf(':')
  const kind = at > 0 ? text.slice(0, at) : 'other'
  const ids = (at > 0 ? text.slice(at + 1) : text).split(',').map((id) => id.trim()).filter(Boolean)
  return { kind: LOCATION_KINDS.some((item) => item.id === kind) ? kind : 'other', checkIds: ids }
}

export function isLocationCode(code) {
  return code?.targetType === 'location'
}

export function locationChecks(code, forms) {
  const { checkIds } = parseLocation(code?.targetId)
  return checkIds.map((id) => (forms || []).find((form) => form.id === id)).filter(Boolean)
}

// Extra hint for the tag-colour step: name this quarter's colour.
export function stepHint(question, now = new Date()) {
  if (question?.id !== 'harness-tags') return question?.help || ''
  try {
    const tag = quarterTag(now)
    const name = tag?.label || tag?.name || tag?.colour || ''
    return name ? 'This quarter is ' + name + '. ' + (question.help || '') : question.help || ''
  } catch {
    return question.help || ''
  }
}

// Check a guided run. stopAt is the id of the step that failed. Steps after
// it are not asked, because the job stops there.
export function assessGuided(form, answers, personName, stopAt = '') {
  const errors = []
  if (!String(personName || '').trim()) errors.push('Add your name.')
  const questions = form?.questions || []
  const stopIndex = stopAt ? questions.findIndex((question) => question.id === stopAt) : -1
  if (stopAt && stopIndex < 0) errors.push('That check item is not on this check.')
  const asked = stopIndex >= 0 ? questions.slice(0, stopIndex + 1) : questions
  const failed = []
  for (const question of asked) {
    const raw = answers?.[question.id]
    const value = raw && typeof raw === 'object' && 'value' in raw ? raw.value : raw
    if (question.type === 'ynna') {
      const picked = value === 'yes' || value === 'no' || value === 'na'
      if (question.required && !picked) errors.push(question.label + ' needs an answer.')
      if (value === 'no') failed.push({ id: question.id, label: question.label })
    } else if (question.required && (value == null || value === '')) {
      errors.push(question.label + ' needs an answer.')
    }
  }
  if (stopIndex >= 0 && !failed.some((item) => item.id === stopAt)) errors.push('The job only stops on a failed item.')
  return { errors, failed, stopped: failed.length > 0 }
}

export function checkResultLabel(value) {
  if (value === 'yes') return 'Pass'
  if (value === 'no') return 'Fail'
  if (value === 'na') return 'N/A'
  return 'Not checked'
}
