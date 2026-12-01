import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '@shared/lib/utils'

type SectionLabelTag = 'h2' | 'h3' | 'span' | 'p'

interface SectionLabelProps extends HTMLAttributes<HTMLElement> {
  /** Which element to render as (default `h3`) — callers keep correct heading semantics. */
  as?: SectionLabelTag
  children: ReactNode
}

export function SectionLabel({ as: Tag = 'h3', className, children, ...rest }: SectionLabelProps) {
  return (
    <Tag className={cn('text-caption font-semibold text-muted-foreground', className)} {...rest}>
      {children}
    </Tag>
  )
}
