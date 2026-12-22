import { seedState } from './seed.js'

export const STORE_KEY = 'si-gear-register-v1'
export const PERSON_KEY = 'si-gear-person'

export function emptyState() {
  return { company: 'Site store', items: [], moves: [] }
}

export function loadState(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STORE_KEY)
    if (!raw) return seedState()
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.items)) return seedState()
    return {
      company: String(parsed.company || 'Site store').slice(0, 80),
      items: parsed.items,
      moves: Array.isArray(parsed.moves) ? parsed.moves : [],
    }
  } catch {
    return seedState()
  }
}

export function saveState(state, storage = globalThis.localStorage) {
  storage?.setItem(STORE_KEY, JSON.stringify(state))
}

export function loadPerson(storage = globalThis.localStorage) {
  try {
    return String(storage?.getItem(PERSON_KEY) || '')
  } catch {
    return ''
  }
}

export function savePerson(name, storage = globalThis.localStorage) {
  storage?.setItem(PERSON_KEY, String(name || '').trim().slice(0, 80))
}
