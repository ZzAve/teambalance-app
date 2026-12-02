import { useReducer, useRef } from 'react'

export type HandoverAction = 'creating' | 'rotating' | 'revoking'

export interface HandoverActionState {
  pending: { kind: 'idle' } | { kind: HandoverAction }
  /** The last action failed; cleared as soon as the next one starts. */
  error: boolean
  /** The last action to succeed was a revoke. */
  justRevoked: boolean
}

export type HandoverActionEvent =
  | { type: 'start'; action: HandoverAction }
  | { type: 'succeed'; action: HandoverAction }
  | { type: 'fail'; action: HandoverAction }

export const initialHandoverActionState: HandoverActionState = {
  pending: { kind: 'idle' },
  error: false,
  justRevoked: false,
}

/**
 * One create / rotate / revoke at a time: a start while another is pending is ignored, so the
 * just-revoked flag and the error always describe the one action the server last answered.
 */
export function handoverActionReducer(
  state: HandoverActionState,
  event: HandoverActionEvent,
): HandoverActionState {
  if (event.type === 'start') {
    if (state.pending.kind !== 'idle') return state
    return { ...state, pending: { kind: event.action }, error: false }
  }
  if (state.pending.kind !== event.action) return state
  if (event.type === 'fail') return { ...state, pending: { kind: 'idle' }, error: true }
  return { pending: { kind: 'idle' }, error: false, justRevoked: event.action === 'revoking' }
}

interface MutationCallbacks {
  onSuccess: () => void
  onError: () => void
}

/**
 * Runs one handover action. `busy` is checked and set synchronously, so a second call before React
 * re-renders is dropped too: `mutate` is not called and nothing reaches the server.
 */
export function runHandoverAction(
  busy: { current: boolean },
  action: HandoverAction,
  mutate: (callbacks: MutationCallbacks) => void,
  dispatch: (event: HandoverActionEvent) => void,
  onSuccess?: () => void,
) {
  if (busy.current) return
  busy.current = true
  dispatch({ type: 'start', action })
  mutate({
    onSuccess: () => {
      busy.current = false
      dispatch({ type: 'succeed', action })
      onSuccess?.()
    },
    onError: () => {
      busy.current = false
      dispatch({ type: 'fail', action })
    },
  })
}

/**
 * The reducer state plus `run`, which goes through `runHandoverAction`. `onSuccess` runs after any
 * action succeeds (each one changes the link, so the copied flag is stale).
 */
export function useHandoverActions(onSuccess?: () => void) {
  const [state, dispatch] = useReducer(handoverActionReducer, initialHandoverActionState)
  const busy = useRef(false)
  const run = (action: HandoverAction, mutate: (callbacks: MutationCallbacks) => void) =>
    runHandoverAction(busy, action, mutate, dispatch, onSuccess)
  return { state, run }
}
