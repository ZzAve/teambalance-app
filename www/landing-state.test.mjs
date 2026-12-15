import { test } from 'node:test'
import assert from 'node:assert/strict'
import { act, initialState, noise, showOldWay, shown, statusText } from './landing-state.mjs'

const copy = { idle: 'idle', attend: 'attend', pay: 'pay', done: 'done', oldBack: 'old back' }
const kinds = ['keep', 'attend', 'attend', 'pay', 'keep', 'attend', 'pay']

test('at the start the whole chat shows and every attend and pay message counts as noise', () => {
  const s = initialState()
  assert.equal(shown(s, kinds), 7)
  assert.equal(noise(s, kinds), 5)
})

test('acting on attend hides only the attend messages', () => {
  const s = act(initialState(), 'attend')
  assert.equal(shown(s, kinds), 4)
  assert.equal(noise(s, kinds), 2)
})

test('acting on both leaves only the messages to keep', () => {
  const s = act(act(initialState(), 'pay'), 'attend')
  assert.equal(shown(s, kinds), 2)
  assert.equal(noise(s, kinds), 0)
})

test('acting on the same kind twice changes nothing', () => {
  const once = act(initialState(), 'pay')
  assert.equal(act(once, 'pay'), once)
})

test('showOldWay brings the whole chat back', () => {
  const s = showOldWay(act(act(initialState(), 'pay'), 'attend'))
  assert.equal(shown(s, kinds), 7)
})

test('statusText says what the last action did, and that only the nice part is left once both are done', () => {
  assert.equal(statusText(initialState(), copy), 'idle')
  const attended = act(initialState(), 'attend')
  assert.equal(statusText(attended, copy), 'attend')
  assert.equal(statusText(act(initialState(), 'pay'), copy), 'pay')
  assert.equal(statusText(act(attended, 'pay'), copy), 'done')
  assert.equal(statusText(showOldWay(attended), copy), 'old back')
})

test('the state is never mutated', () => {
  const s0 = initialState()
  act(s0, 'attend')
  assert.deepEqual(s0, initialState())
})
