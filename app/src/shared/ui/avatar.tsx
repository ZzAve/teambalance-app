import { useState } from 'react'
import { avatarColor, avatarInitials } from '@shared/lib/avatar'

const SIZES = {
  xs: 'size-5 text-caption',
  sm: 'h-8 w-8 text-caption',
  md: 'h-16 w-16 text-body',
  lg: 'h-28 w-28 text-title',
}

export function Avatar({
  userId,
  name,
  size = 'sm',
  photoUrl,
}: {
  userId: string
  name: string
  size?: keyof typeof SIZES
  photoUrl?: string
}) {
  const [failedUrl, setFailedUrl] = useState<string>()
  if (photoUrl && photoUrl !== failedUrl) {
    // Decorative: every place an avatar appears also shows or labels the name.
    return (
      <img
        src={photoUrl}
        alt=""
        onError={() => setFailedUrl(photoUrl)}
        className={`shrink-0 rounded-full object-cover ${SIZES[size]}`}
      />
    )
  }
  const { bg, ink } = avatarColor(userId)
  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${SIZES[size]}`}
      style={{ backgroundColor: bg, color: ink }}
    >
      {avatarInitials(name)}
    </div>
  )
}
