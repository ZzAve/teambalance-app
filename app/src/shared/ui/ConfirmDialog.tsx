import type { ReactNode } from 'react'
import { Button } from './button'
import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './dialog'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: ReactNode
  confirmLabel: string
  onConfirm: () => void
  /** Cancel button, overlay click and Escape. */
  onCancel: () => void
  /**
   * Where focus goes when the dialog closes. Radix returns it to a `DialogTrigger`, which a dialog opened
   * from state has none of, so focus would fall to the page; the caller can prevent that and focus the
   * control that opened it.
   */
  onCloseAutoFocus?: (event: Event) => void
  /** Optional body between the header and the footer. */
  children?: ReactNode
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
  onCloseAutoFocus,
  children,
}: ConfirmDialogProps) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onCancel()}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          {/* Keeps a long title clear of the close button; centred on phones, so padded on both sides there. */}
          <DialogTitle className="px-4 sm:pl-0">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
