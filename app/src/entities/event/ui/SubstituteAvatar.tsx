import { avatarInitials } from '@shared/lib/avatar'
import { cn } from '@shared/lib/utils'

export function SubstituteAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-purple text-caption font-bold text-purple-ink',
        className,
      )}
    >
      {avatarInitials(name)}
    </span>
  )
}
