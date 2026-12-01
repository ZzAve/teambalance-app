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
  if (isDirty) return 'prompt'
  if (visibility === 'hidden') return 'auto'
  if (!hasInteracted) return 'auto'
  return 'defer'
}
