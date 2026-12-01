type UpdateAction = 'activate' | 'auto' | 'defer' | 'prompt'

export interface UpdateSignals {
  /** A previous worker already controls the page — false on a first install (nothing to prompt). */
  hasController: boolean
  /** The user has produced real input this session (first pointer/keydown). */
  hasInteracted: boolean
  /** Current document visibility — a hidden tab can be refreshed silently. */
  visibility: DocumentVisibilityState
  /** Unsaved forms or in-flight mutations — a reload would lose work, so never auto-apply. */
  isDirty: boolean
}

export function decideUpdateAction({
  hasController,
  hasInteracted,
  visibility,
  isDirty,
}: UpdateSignals): UpdateAction {
  if (!hasController) return 'activate'
  // Unsaved / in-flight state — never auto-reload; let the user pick the moment. This takes
  // precedence over the hidden-tab case: a half-filled form still lives in memory even when the tab
  // is backgrounded, and a silent reload there would discard it just the same.
  if (isDirty) return 'prompt'
  if (visibility === 'hidden') return 'auto'
  if (!hasInteracted) return 'auto'
  return 'defer'
}
