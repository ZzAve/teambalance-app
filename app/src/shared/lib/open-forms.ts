import { useEffect } from 'react'

// Forms open right now (create-event sheet, edit-event dialog, bulletin compose sheet). An open
// form counts as unsaved work: a service-worker update must not reload the page over it.
let openForms = 0

/** Counts one form as open until the returned release runs (extra calls are ignored). */
export function holdOpenForm(): () => void {
  openForms++
  let released = false
  return () => {
    if (released) return
    released = true
    openForms--
  }
}

export const hasOpenForms = () => openForms > 0

/** Holds the form open for as long as `open` is true and the component is mounted. */
export function useOpenFormHold(open: boolean): void {
  useEffect(() => (open ? holdOpenForm() : undefined), [open])
}
