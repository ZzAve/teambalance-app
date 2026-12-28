import { useState, type ReactNode } from 'react'
import { Unlink } from 'lucide-react'
import { avatarColor, avatarInitials } from '@shared/lib/avatar'

const SIZES = {
  xs: 'size-5 text-caption',
  sm: 'h-8 w-8 text-caption',
  md: 'h-16 w-16 text-body',
  lg: 'h-28 w-28 text-title',
}

// Top right: the shirt number takes the bottom of a face. The larger the circle, the further in its edge is.
const BADGES = {
  xs: '-right-0.5 -top-0.5 size-2.5',
  sm: '-right-1 -top-1 size-3.5',
  md: 'right-0 top-0 size-3.5',
  lg: 'right-2 top-2 size-3.5',
}

export function Avatar({
  userId,
  name,
  size = 'sm',
  photoUrl,
  noAccount = false,
}: {
  userId: string
  name: string
  size?: keyof typeof SIZES
  photoUrl?: string
  /** Marks a Member without an Account (ADR-0051). The badge is decorative: say it in the control's name. */
  noAccount?: boolean
}) {
  const [failedUrl, setFailedUrl] = useState<string>()
  const marked = (face: ReactNode) =>
    noAccount ? (
      <span className="relative flex shrink-0">
        {face}
        <span
          aria-hidden="true"
          data-slot="no-account"
          className={`absolute flex items-center justify-center rounded-full bg-no-account text-no-account-foreground ring-2 ring-background ${BADGES[size]}`}
        >
          {/* A 10px dot has no room for a glyph. */}
          {size !== 'xs' && <Unlink size={10} strokeWidth={2.5} />}
        </span>
      </span>
    ) : (
      face
    )
  if (photoUrl && photoUrl !== failedUrl) {
    // Decorative: every place an avatar appears also shows or labels the name.
    return marked(
      <img
        src={photoUrl}
        alt=""
        onError={() => setFailedUrl(photoUrl)}
        className={`shrink-0 rounded-full object-cover ${SIZES[size]}`}
      />,
    )
  }
  const { bg, ink } = avatarColor(userId)
  return marked(
    <div
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${SIZES[size]}`}
      style={{ backgroundColor: bg, color: ink }}
    >
      {avatarInitials(name)}
    </div>,
  )
}
