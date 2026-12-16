import assert from 'node:assert/strict'
import test from 'node:test'
import { assessGuided, encodeLocation, GUIDED_CHECKS, locationChecks, parseLocation } from './locations.js'
import { displayAnswer, resolveQrForms } from './qrForms.js'

test('location target round-trips kind and checks', () => {
  const id = encodeLocation('store', ['store-check', 'take5', 'store-check'])
  assert.equal(id, 'store:store-check,take5')
  assert.deepEqual(parseLocation(id), { kind: 'store', checkIds: ['store-check', 'take5'] })
  assert.throws(() => encodeLocation('crib', []))
  assert.equal(parseLocation('bogus:take5').kind, 'other')
})

test('guided checks are always offered next to stored forms', () => {
  const forms = resolveQrForms([{ id: 'custom', title: 'Custom', questions: [{ id: 'a', type: 'text', label: 'A' }] }])
  assert.ok(forms.some((form) => form.id === 'custom'))
  for (const check of GUIDED_CHECKS) assert.ok(forms.find((form) => form.id === check.id)?.guided)
  const code = { targetType: 'location', targetId: 'crib:crib-room-check,take5' }
  assert.deepEqual(locationChecks(code, resolveQrForms(null)).map((form) => form.id), ['crib-room-check', 'take5'])
  assert.deepEqual(locationChecks(code, forms).map((form) => form.id), ['crib-room-check'])
})

test('a failed step stops the job without asking later steps', () => {
  const form = GUIDED_CHECKS.find((item) => item.id === 'store-check')
  const stop = assessGuided(form, { 'harness-tags': 'no' }, 'TEST – Sam', 'harness-tags')
  assert.deepEqual(stop.errors, [])
  assert.equal(stop.stopped, true)
  assert.equal(stop.failed[0].id, 'harness-tags')
  const early = assessGuided(form, { 'harness-tags': 'yes' }, 'TEST – Sam', 'harness-tags')
  assert.ok(early.errors.length)
  const partial = assessGuided(form, { 'harness-tags': 'yes' }, 'TEST – Sam', '')
  assert.ok(partial.errors.length)
  const all = Object.fromEntries(form.questions.map((q) => [q.id, 'yes']))
  const pass = assessGuided(form, all, 'TEST – Sam', '')
  assert.deepEqual(pass.errors, [])
  assert.equal(pass.stopped, false)
  assert.equal(assessGuided(form, all, '', '').errors[0], 'Add your name.')
})

test('check answers read as pass and fail', () => {
  assert.equal(displayAnswer({ type: 'ynna', style: 'check', value: 'no' }), 'Fail')
  assert.equal(displayAnswer({ type: 'ynna', value: 'no' }), 'No')
})
