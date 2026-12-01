import { describe, expect, it, vi } from 'vitest'
import {
  type HandoverActionEvent,
  handoverActionReducer,
  initialHandoverActionState,
  runHandoverAction,
} from './handover-action-state'

const run = (...events: Parameters<typeof handoverActionReducer>[1][]) =>
  events.reduce(handoverActionReducer, initialHandoverActionState)

describe('handoverActionReducer', () => {
  it('starts idle, with no error and no revoke', () => {
    expect(initialHandoverActionState).toEqual({ pending: { kind: 'idle' }, error: false, justRevoked: false })
  })

  it('marks the started action as pending', () => {
    expect(run({ type: 'start', action: 'rotating' }).pending).toEqual({ kind: 'rotating' })
  })

  it('ignores a second start while an action is pending', () => {
    const state = run({ type: 'start', action: 'rotating' }, { type: 'start', action: 'revoking' })
    expect(state.pending).toEqual({ kind: 'rotating' })
  })

  it('clears the previous error when a new action starts', () => {
    const state = run(
      { type: 'start', action: 'rotating' },
      { type: 'fail', action: 'rotating' },
      { type: 'start', action: 'revoking' },
    )
    expect(state.error).toBe(false)
  })

  it('shows no error after a failed rotate is followed by a successful revoke', () => {
    const state = run(
      { type: 'start', action: 'rotating' },
      { type: 'fail', action: 'rotating' },
      { type: 'start', action: 'revoking' },
      { type: 'succeed', action: 'revoking' },
    )
    expect(state).toEqual({ pending: { kind: 'idle' }, error: false, justRevoked: true })
  })

  it('keeps the error until the next action starts', () => {
    const state = run({ type: 'start', action: 'creating' }, { type: 'fail', action: 'creating' })
    expect(state).toEqual({ pending: { kind: 'idle' }, error: true, justRevoked: false })
  })

  it('leaves the revoked view after a create succeeds', () => {
    const state = run(
      { type: 'start', action: 'revoking' },
      { type: 'succeed', action: 'revoking' },
      { type: 'start', action: 'creating' },
      { type: 'succeed', action: 'creating' },
    )
    expect(state.justRevoked).toBe(false)
  })

  it('keeps the revoked view, with an error, when a create after a revoke fails', () => {
    const state = run(
      { type: 'start', action: 'revoking' },
      { type: 'succeed', action: 'revoking' },
      { type: 'start', action: 'creating' },
      { type: 'fail', action: 'creating' },
    )
    expect(state).toEqual({ pending: { kind: 'idle' }, error: true, justRevoked: true })
  })

  it('ignores the result of an action that is not the pending one', () => {
    const pending = run({ type: 'start', action: 'rotating' })
    expect(handoverActionReducer(pending, { type: 'succeed', action: 'revoking' })).toBe(pending)
  })
})

describe('runHandoverAction', () => {
  const setup = () => {
    const busy = { current: false }
    const events: HandoverActionEvent[] = []
    const onSuccess = vi.fn()
    const callbacks: Parameters<Parameters<typeof runHandoverAction>[2]>[0][] = []
    const runAction = (action: HandoverActionEvent['action']) =>
      runHandoverAction(busy, action, (cb) => callbacks.push(cb), (e) => events.push(e), onSuccess)
    return { events, onSuccess, callbacks, runAction }
  }

  it('sends one request when two actions start before either settles', () => {
    const { callbacks, events, runAction } = setup()
    runAction('rotating')
    runAction('revoking')
    expect(callbacks).toHaveLength(1)
    expect(events).toEqual([{ type: 'start', action: 'rotating' }])
  })

  it('accepts the next action once the pending one has settled', () => {
    const { callbacks, events, onSuccess, runAction } = setup()
    runAction('rotating')
    callbacks[0].onError()
    runAction('revoking')
    callbacks[1].onSuccess()
    expect(callbacks).toHaveLength(2)
    expect(events).toEqual([
      { type: 'start', action: 'rotating' },
      { type: 'fail', action: 'rotating' },
      { type: 'start', action: 'revoking' },
      { type: 'succeed', action: 'revoking' },
    ])
    expect(onSuccess).toHaveBeenCalledTimes(1)
  })
})
