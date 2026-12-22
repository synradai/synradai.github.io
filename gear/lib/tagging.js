// Western Australian quarterly tagging.
// Red Dec–Feb, green Mar–May, blue Jun–Aug, yellow Sep–Nov.

import { perthDate } from './time.js'

export const TAG_COLOURS = [
  { id: 'red', label: 'Red', color: '#c2410c', months: [12, 1, 2], season: 'Dec–Feb' },
  { id: 'green', label: 'Green', color: '#1f7a45', months: [3, 4, 5], season: 'Mar–May' },
  { id: 'blue', label: 'Blue', color: '#1d4e89', months: [6, 7, 8], season: 'Jun–Aug' },
  { id: 'yellow', label: 'Yellow', color: '#a16207', months: [9, 10, 11], season: 'Sep–Nov' },
]

function parts(input) {
  const iso = input instanceof Date ? perthDate(input) : String(input || '').slice(0, 10)
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return null
  return { year, month, day, iso }
}

export function quarterTag(input = new Date()) {
  const when = parts(input)
  if (!when) return TAG_COLOURS[0]
  return TAG_COLOURS.find((item) => item.months.includes(when.month)) || TAG_COLOURS[0]
}

function lastDay(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function quarterBounds(input = new Date()) {
  const when = parts(input) || parts(new Date())
  const tag = quarterTag(when.iso)
  let startYear = when.year
  let startMonth = tag.months[0]
  if (tag.id === 'red') {
    startMonth = 12
    startYear = when.month === 12 ? when.year : when.year - 1
  }
  const endMonth = tag.months[tag.months.length - 1]
  const endYear = endMonth < startMonth ? startYear + 1 : startYear
  const pad = (value) => String(value).padStart(2, '0')
  return {
    tag,
    start: `${startYear}-${pad(startMonth)}-01`,
    end: `${endYear}-${pad(endMonth)}-${pad(lastDay(endYear, endMonth))}`,
  }
}

export function daysUntil(iso, now = new Date()) {
  const target = String(iso || '').slice(0, 10)
  const today = perthDate(now)
  if (!target || !today) return null
  const start = Date.parse(`${today}T00:00:00Z`)
  const end = Date.parse(`${target}T00:00:00Z`)
  if (Number.isNaN(start) || Number.isNaN(end)) return null
  return Math.round((end - start) / 86400000)
}

function sameColour(value, tag) {
  const text = String(value || '').trim().toLowerCase()
  if (!text) return false
  return text === tag.id || text === tag.label.toLowerCase()
}

// A tagged item is in date only when the colour and the test date both
// fall in the current Perth quarter. Anything else is locked out.
export function tagStatus(item, now = new Date()) {
  const due = quarterBounds(now)
  const colour = String(item?.tagColour || '').trim()
  const tagged = String(item?.taggedOn || '').slice(0, 10)
  const colourOk = sameColour(colour, due.tag)
  const dateOk = Boolean(tagged) && tagged >= due.start && tagged <= due.end
  if (colourOk && dateOk) {
    const days = daysUntil(due.end, now)
    return {
      state: 'in_date',
      label: 'In date',
      reason: '',
      due,
      dueSoon: days != null && days >= 0 && days <= 14,
    }
  }
  let reason = 'No quarterly tag'
  if (colour && !colourOk) reason = 'Wrong colour for this quarter'
  else if (colourOk && !dateOk) reason = tagged ? 'Tag is from an earlier quarter' : 'No tag date'
  else if (!colour && tagged) reason = 'No tag colour'
  return { state: 'locked', label: 'Locked out', reason, due, dueSoon: false }
}
