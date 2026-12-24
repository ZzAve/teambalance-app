import { teamPhotoUrl } from '@shared/api/photos'
import { Avatar } from '@shared/ui/avatar'
import { useTranslation } from 'react-i18next'

export function MemberFace({
  userId,
  name,
  shirtNumber,
  photoVersion,
  size,
  hasAccount,
}: {
  userId: string
  name: string
  shirtNumber?: number
  photoVersion?: string
  size: 'md' | 'lg'
  /** Only an explicit `false` marks the face: an API from before the field sends nothing. */
  hasAccount?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="relative">
      <Avatar
        userId={userId}
        name={name}
        size={size}
        noAccount={hasAccount === false}
        photoUrl={photoVersion ? teamPhotoUrl(userId, photoVersion) : undefined}
      />
      {/* The API sends null for "no number" although the generated type says undefined. */}
      {typeof shirtNumber === 'number' && (
        <span
          aria-label={t('member.shirtNumber', { number: shirtNumber })}
          className={[
            'absolute rounded-full border-background bg-foreground text-center font-bold text-background',
            size === 'md'
              ? '-bottom-1 left-1/2 min-w-6 -translate-x-1/2 border-2 px-1 text-caption leading-4'
              : '-right-1 -bottom-1 min-w-9 border-4 px-1.5 font-display text-body',
          ].join(' ')}
        >
          {shirtNumber}
        </span>
      )}
    </div>
  )
}
