import { Button } from './button'
import { useTranslation } from 'react-i18next'

interface UpdateToastProps {
  /** Whether the update-available toast is shown. Hidden renders nothing. */
  show: boolean
  onReload: () => void
}

export function UpdateToast({ show, onReload }: UpdateToastProps) {
  const { t } = useTranslation()
  if (!show) return null
  return (
    <div
      role="alert"
      className="fixed inset-x-0 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-50 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-full border border-border bg-card px-4 py-2 shadow-lg"
    >
      <span className="text-small">{t('shell.update.available')}</span>
      <Button size="sm" onClick={onReload}>
        {t('shell.update.reload')}
      </Button>
    </div>
  )
}
