import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@shared/lib/utils'

interface SectionHeadingProps extends HTMLAttributes<HTMLHeadingElement> {
  /** Which heading level to render (default `h2`) — callers keep the page outline correct. */
  as?: 'h2' | 'h3'
  children: ReactNode
}

/**
 * The heading of one section of a page (Members, Payments, Toppers…). DM Sans, not Grandstander:
 * the display face is kept for the wordmark, page titles and stats, so a section never competes
 * with the page it sits on. For a small label above a group of fields, use SectionLabel.
 */
export function SectionHeading({ as: Tag = 'h2', className, children, ...rest }: SectionHeadingProps) {
  return (
    <Tag className={cn('text-lead font-semibold leading-tight', className)} {...rest}>
      {children}
    </Tag>
  )
}
