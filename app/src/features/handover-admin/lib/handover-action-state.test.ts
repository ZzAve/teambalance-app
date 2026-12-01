import { describe, expect, it } from 'vitest'
import { handoverActionReducer, initialHandoverActionState } from './handover-action-state'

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

  it('ignores the result of an action that is not the pending one', () => {
    const pending = run({ type: 'start', action: 'rotating' })
    expect(handoverActionReducer(pending, { type: 'succeed', action: 'revoking' })).toBe(pending)
  })
})
