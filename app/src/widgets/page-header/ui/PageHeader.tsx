import { useTranslation } from 'react-i18next'
import { useLayoutEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@shared/ui/button'
import { usePageHeaderSlot } from '@shared/ui/AppShellFrame'

interface PageHeaderProps {
  title: string
  backTo?: string
  backLabel?: string
  actions?: ReactNode
}

export function PageHeader({ title, backTo, backLabel, actions }: PageHeaderProps) {
  const { t } = useTranslation()
  const header = usePageHeaderSlot()
  const nested = backTo !== undefined
  const setNested = header?.setNested

  useLayoutEffect(() => {
    if (!setNested || !nested) return
    setNested(true)
    return () => setNested(false)
  }, [setNested, nested])

  if (!header?.slot) return null

  const Heading = nested ? 'h2' : 'h1'
  return createPortal(
    <>
      {backTo && (
        <Button asChild variant="ghost" size="icon" className="h-11 w-11 shrink-0">
          <Link to={backTo} aria-label={backLabel ?? t('pageHeader.back')}>
            <ArrowLeft size={18} />
          </Link>
        </Button>
      )}
      {title && (
        <Heading
          className={`min-w-0 flex-1 truncate font-display ${nested ? 'text-body font-semibold' : 'pl-1 text-title font-bold'}`}
        >
          {title}
        </Heading>
      )}
      {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
    </>,
    header.slot,
  )
}
