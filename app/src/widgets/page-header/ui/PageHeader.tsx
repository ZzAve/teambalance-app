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
  /** Accessible name for the back control — say where it goes ("Back to events"), not just "Back". */
  backLabel?: string
  actions?: ReactNode
}

/**
 * Without `backTo` the page is top-level: the title sits between the monogram and the team chip and
 * is the page's `h1`. With `backTo` the page is nested: the monogram and the team chip leave the bar
 * while this is mounted, and the title is an `h2`, because nested pages carry their full, unclipped
 * name as the `h1` in their content.
 */
export function PageHeader({ title, backTo, backLabel, actions }: PageHeaderProps) {
  const { t } = useTranslation()
  const header = usePageHeaderSlot()
  const nested = backTo !== undefined
  const setNested = header?.setNested

  // Layout effect, so the monogram and the team chip are gone before the first paint of a nested page.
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
        // asChild so the 44px touch target (F7) is the anchor itself — a real link, not a button
        // nested inside one.
        <Button asChild variant="ghost" size="icon" className="h-11 w-11 shrink-0">
          <Link to={backTo} aria-label={backLabel ?? t('pageHeader.back')}>
            <ArrowLeft size={18} />
          </Link>
        </Button>
      )}
      {title && (
        // Grandstander's tall ascent puts its capitals above the line box's centre; `top` moves them down onto the
        // centre line of the back arrow (nested) or the monogram and team chip, without changing the bar's height.
        // The em values differ because the two sizes have different line-height ratios (measured with fonts loaded).
        <Heading
          className={`relative min-w-0 flex-1 truncate font-display ${nested ? 'top-[0.15em] text-body font-semibold' : 'top-[0.1em] pl-1 text-title font-bold'}`}
        >
          {title}
        </Heading>
      )}
      {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
    </>,
    header.slot,
  )
}
