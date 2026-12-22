const ALPHABET = 'abcdefghijkmnopqrstuvwxyz23456789'

export function newId() {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function newToken() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join('')
}

export function scanUrl(token, origin = '') {
  const base = String(origin || '').replace(/\/?$/, '/')
  return `${base}#/s/${encodeURIComponent(token)}`
}

export function tokenFromScan(text) {
  const raw = String(text || '').trim()
  if (!raw) return ''
  const hash = raw.includes('#') ? raw.slice(raw.indexOf('#') + 1) : raw
  const match = hash.match(/(?:^|\/)s\/([A-Za-z0-9_-]{8,40})/)
  if (match) return match[1]
  if (/^[A-Za-z0-9_-]{8,40}$/.test(raw)) return raw
  return ''
}
