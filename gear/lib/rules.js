import { newId } from './ids.js'
import { isTagged } from './registers.js'
import { tagStatus } from './tagging.js'
import { perthDate } from './time.js'

export function itemState(item, now = new Date()) {
  if (!item) return { state: 'missing', label: 'Not found', reason: 'No item for that code.' }
  if (item.status === 'oos') {
    return { state: 'oos', label: 'Out of service', reason: item.oosReason || 'Taken out of service.' }
  }
  if (isTagged(item.register)) {
    const tag = tagStatus(item, now)
    if (tag.state === 'locked') {
      return { state: 'locked', label: 'Locked out', reason: tag.reason, tag }
    }
    if (item.status === 'out') {
      return { state: 'out', label: 'Signed out', reason: item.holder ? `With ${item.holder}` : 'Signed out', tag }
    }
    return { state: 'in', label: 'In store', reason: tag.dueSoon ? 'Quarter ends within 14 days' : '', tag }
  }
  if (item.status === 'out') {
    return { state: 'out', label: 'Signed out', reason: item.holder ? `With ${item.holder}` : 'Signed out' }
  }
  return { state: 'in', label: 'In store', reason: '' }
}

export function canSignOut(item, now = new Date()) {
  const state = itemState(item, now)
  if (state.state === 'in') return { ok: true }
  if (state.state === 'out') return { ok: false, error: `${item.name} is already signed out.` }
  if (state.state === 'locked') return { ok: false, error: `${item.name} is locked out. ${state.reason}.` }
  if (state.state === 'oos') return { ok: false, error: `${item.name} is out of service.` }
  return { ok: false, error: 'That item cannot be signed out.' }
}

function cleanName(value) {
  return String(value || '').trim().slice(0, 80)
}

function stamp(now) {
  return now instanceof Date ? now.toISOString() : new Date().toISOString()
}

function move(item, action, person, now, extra = {}) {
  return {
    id: newId(),
    itemId: item.id,
    token: item.token,
    register: item.register,
    name: item.name,
    assetId: item.assetId,
    action,
    person: cleanName(person),
    at: stamp(now),
    note: String(extra.note || '').trim().slice(0, 240),
    dueBack: extra.dueBack || '',
  }
}

export function signOut(state, input, now = new Date()) {
  const person = cleanName(input?.person)
  if (!person) return { ok: false, error: 'Add the name of the person taking it.' }
  const item = (state.items || []).find((row) => row.token === input?.token || row.id === input?.itemId)
  const allowed = canSignOut(item, now)
  if (!allowed.ok) return allowed
  const dueBack = String(input?.dueBack || '').slice(0, 10)
  const nextItem = {
    ...item,
    status: 'out',
    holder: person,
    signedOutAt: stamp(now),
    dueBack,
    updatedAt: stamp(now),
  }
  return {
    ok: true,
    state: replaceItem(state, nextItem, move(nextItem, 'out', person, now, { note: input?.note, dueBack })),
    item: nextItem,
  }
}

export function signIn(state, input, now = new Date()) {
  const person = cleanName(input?.person)
  if (!person) return { ok: false, error: 'Add the name of the person bringing it back.' }
  const item = (state.items || []).find((row) => row.token === input?.token || row.id === input?.itemId)
  if (!item) return { ok: false, error: 'No item for that code.' }
  if (item.status !== 'out') return { ok: false, error: `${item.name} is not signed out.` }
  const damaged = input?.condition === 'damaged'
  const nextItem = {
    ...item,
    status: damaged ? 'oos' : 'in',
    holder: '',
    signedOutAt: '',
    dueBack: '',
    oosReason: damaged ? (cleanName(input?.note) || 'Damaged on return') : '',
    updatedAt: stamp(now),
  }
  const action = damaged ? 'oos' : 'in'
  return {
    ok: true,
    state: replaceItem(state, nextItem, move(nextItem, action, person, now, { note: input?.note })),
    item: nextItem,
  }
}

export function applyTag(state, input, now = new Date()) {
  const item = (state.items || []).find((row) => row.id === input?.itemId)
  if (!item) return { ok: false, error: 'No item for that code.' }
  if (!isTagged(item.register)) return { ok: false, error: 'Tool store items do not take a quarterly tag.' }
  const taggedOn = String(input?.taggedOn || perthDate(now)).slice(0, 10)
  const tagColour = String(input?.tagColour || '').trim().toLowerCase()
  if (!tagColour) return { ok: false, error: 'Pick the tag colour.' }
  const nextItem = {
    ...item,
    tagColour,
    taggedOn,
    updatedAt: stamp(now),
  }
  return {
    ok: true,
    state: replaceItem(state, nextItem, move(nextItem, 'tag', input?.person || 'Store', now, {
      note: `${tagColour} tag, ${taggedOn}`,
    })),
    item: nextItem,
  }
}

export function setService(state, input, now = new Date()) {
  const item = (state.items || []).find((row) => row.id === input?.itemId)
  if (!item) return { ok: false, error: 'No item for that code.' }
  const out = input?.status === 'oos'
  if (out && item.status === 'out') return { ok: false, error: 'Sign it back in before taking it out of service.' }
  const nextItem = {
    ...item,
    status: out ? 'oos' : (item.status === 'out' ? 'out' : 'in'),
    oosReason: out ? (cleanName(input?.reason) || 'Out of service') : '',
    updatedAt: stamp(now),
  }
  return {
    ok: true,
    state: replaceItem(state, nextItem, move(nextItem, out ? 'oos' : 'service', input?.person || 'Store', now, {
      note: nextItem.oosReason,
    })),
    item: nextItem,
  }
}

export function addItem(state, input, now = new Date()) {
  const name = cleanName(input?.name)
  const assetId = cleanName(input?.assetId)
  const register = String(input?.register || '')
  if (!name) return { ok: false, error: 'Add the item name.' }
  if (!assetId) return { ok: false, error: 'Add the asset ID.' }
  if (!['electrical', 'rigging', 'wah', 'stores'].includes(register)) {
    return { ok: false, error: 'Pick a register.' }
  }
  const taken = (state.items || []).some((row) => row.assetId.toLowerCase() === assetId.toLowerCase())
  if (taken) return { ok: false, error: 'That asset ID is already on a register.' }
  const item = {
    id: newId(),
    token: input.token,
    register,
    name,
    assetId,
    location: cleanName(input?.location) || 'Store',
    notes: String(input?.notes || '').trim().slice(0, 240),
    tagColour: isTagged(register) ? String(input?.tagColour || '').trim().toLowerCase() : '',
    taggedOn: isTagged(register) ? String(input?.taggedOn || '').slice(0, 10) : '',
    status: 'in',
    holder: '',
    signedOutAt: '',
    dueBack: '',
    oosReason: '',
    example: false,
    createdAt: stamp(now),
    updatedAt: stamp(now),
  }
  return {
    ok: true,
    item,
    state: {
      ...state,
      items: [...(state.items || []), item],
      moves: [move(item, 'add', input?.person || 'Store', now), ...(state.moves || [])],
    },
  }
}

function replaceItem(state, item, entry) {
  return {
    ...state,
    items: (state.items || []).map((row) => (row.id === item.id ? item : row)),
    moves: [entry, ...(state.moves || [])].slice(0, 400),
  }
}

export function counts(state, now = new Date()) {
  const summary = { total: 0, inStore: 0, out: 0, locked: 0, oos: 0, dueSoon: 0 }
  for (const item of state.items || []) {
    summary.total += 1
    const stateNow = itemState(item, now)
    if (stateNow.state === 'in') summary.inStore += 1
    if (stateNow.state === 'out') summary.out += 1
    if (stateNow.state === 'locked') summary.locked += 1
    if (stateNow.state === 'oos') summary.oos += 1
    if (stateNow.tag?.dueSoon && stateNow.state !== 'locked') summary.dueSoon += 1
  }
  return summary
}
