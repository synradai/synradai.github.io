import test from 'node:test'
import assert from 'node:assert/strict'
import { quarterBounds, quarterTag, tagStatus } from './tagging.js'
import { canSignOut, counts, itemState, signIn, signOut, applyTag } from './rules.js'
import { tokenFromScan } from './ids.js'

const redDay = new Date('2026-12-22T02:00:00.000Z')

function item(partial) {
  return {
    id: 'item-1',
    token: 'tokentoken12',
    register: 'electrical',
    name: 'Angle grinder',
    assetId: 'EG-14',
    status: 'in',
    holder: '',
    tagColour: 'red',
    taggedOn: '2026-12-04',
    ...partial,
  }
}

test('December is the red quarter in Perth', () => {
  assert.equal(quarterTag(redDay).id, 'red')
  assert.deepEqual(quarterBounds(redDay), {
    tag: quarterTag(redDay),
    start: '2026-12-01',
    end: '2027-02-28',
  })
})

test('a current red tag is in date and a yellow tag is locked out', () => {
  assert.equal(tagStatus(item(), redDay).state, 'in_date')
  const expired = tagStatus(item({ tagColour: 'yellow', taggedOn: '2026-10-12' }), redDay)
  assert.equal(expired.state, 'locked')
  assert.match(expired.reason, /Wrong colour/)
})

test('locked gear cannot be signed out', () => {
  const locked = item({ tagColour: 'yellow', taggedOn: '2026-10-12' })
  assert.equal(canSignOut(locked, redDay).ok, false)
  const result = signOut({ items: [locked], moves: [] }, { token: locked.token, person: 'Sam' }, redDay)
  assert.equal(result.ok, false)
})

test('in-date gear signs out and back in', () => {
  const start = { items: [item()], moves: [] }
  const out = signOut(start, { token: 'tokentoken12', person: 'Sam', dueBack: '2026-12-23' }, redDay)
  assert.equal(out.ok, true)
  assert.equal(out.item.status, 'out')
  assert.equal(out.item.holder, 'Sam')
  const back = signIn(out.state, { token: 'tokentoken12', person: 'Sam', condition: 'ok' }, redDay)
  assert.equal(back.ok, true)
  assert.equal(back.item.status, 'in')
  assert.equal(back.item.holder, '')
})

test('a damaged return goes out of service', () => {
  const start = { items: [item({ status: 'out', holder: 'Sam' })], moves: [] }
  const back = signIn(start, { token: 'tokentoken12', person: 'Sam', condition: 'damaged', note: 'Guard missing' }, redDay)
  assert.equal(back.item.status, 'oos')
  assert.equal(itemState(back.item, redDay).state, 'oos')
})

test('tool store items sign out without a quarterly tag', () => {
  const tool = item({ register: 'stores', name: 'Torque wrench', assetId: 'TW-01', tagColour: '', taggedOn: '' })
  assert.equal(itemState(tool, redDay).state, 'in')
  const out = signOut({ items: [tool], moves: [] }, { itemId: tool.id, person: 'Riley' }, redDay)
  assert.equal(out.ok, true)
})

test('retagging with this quarter colour brings an item back into date', () => {
  const locked = item({ tagColour: 'yellow', taggedOn: '2026-10-12' })
  const tagged = applyTag({ items: [locked], moves: [] }, { itemId: locked.id, tagColour: 'red', taggedOn: '2026-12-22' }, redDay)
  assert.equal(tagged.ok, true)
  assert.equal(itemState(tagged.item, redDay).state, 'in')
})

test('scan text can be a full gear link or a bare token', () => {
  assert.equal(tokenFromScan('https://synradai.github.io/gear/#/s/tokentoken12'), 'tokentoken12')
  assert.equal(tokenFromScan('tokentoken12'), 'tokentoken12')
  assert.equal(tokenFromScan('not a code'), '')
})

test('counts split in store, out, and locked', () => {
  const summary = counts({
    items: [
      item(),
      item({ id: '2', status: 'out', holder: 'Sam' }),
      item({ id: '3', tagColour: 'yellow', taggedOn: '2026-10-12' }),
    ],
  }, redDay)
  assert.equal(summary.inStore, 1)
  assert.equal(summary.out, 1)
  assert.equal(summary.locked, 1)
})
