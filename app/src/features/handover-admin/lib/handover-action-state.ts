import { useReducer } from 'react'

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
 * Runs one handover action through the reducer. `mutate` receives the callbacks to report its
 * outcome; it is not called at all while another action is pending, so nothing reaches the server.
 * `onSuccess` runs after any action succeeds (each one changes the link, so the copied flag is stale).
 */
export function useHandoverActions(onSuccess?: () => void) {
  const [state, dispatch] = useReducer(handoverActionReducer, initialHandoverActionState)
  const run = (action: HandoverAction, mutate: (callbacks: MutationCallbacks) => void) => {
    if (state.pending.kind !== 'idle') return
    dispatch({ type: 'start', action })
    mutate({
      onSuccess: () => {
        dispatch({ type: 'succeed', action })
        onSuccess?.()
      },
      onError: () => dispatch({ type: 'fail', action }),
    })
  }
  return { state, run }
}
