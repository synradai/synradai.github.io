// Dates are read in Australia/Perth. A bare date is already a Perth day.

export function perthDateTimeLocal(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-AU', {
    timeZone: 'Australia/Perth',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (type) => parts.find((part) => part.type === type)?.value || ''
  let hour = get('hour')
  if (hour === '24') hour = '00'
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`
}

export function perthDate(date = new Date()) {
  return perthDateTimeLocal(date).slice(0, 10)
}

export function formatDay(iso) {
  const [year, month, day] = String(iso || '').slice(0, 10).split('-').map(Number)
  if (!year || !month || !day) return ''
  return new Intl.DateTimeFormat('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

export function formatWhen(value) {
  const text = String(value || '')
  if (!text) return ''
  const date = new Date(text)
  if (Number.isNaN(date.getTime())) return text.replace('T', ' ')
  return new Intl.DateTimeFormat('en-AU', {
    timeZone: 'Australia/Perth',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}
