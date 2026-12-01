/**
 * Wraps a dialog's onOpenChange so a close is ignored while it saves: the save's success then closes
 * the dialog it came from, and a failure still has a dialog to show its error in.
 */
export const holdOpenWhileBusy =
  (busy: boolean, onOpenChange: (open: boolean) => void) =>
  (open: boolean): void => {
    if (!open && busy) return
    onOpenChange(open)
  }
