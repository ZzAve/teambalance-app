import { Avatar } from '@shared/ui/avatar'
import { teamPhotoUrl } from '@shared/api/photos'
import { SubstituteAvatar } from './SubstituteAvatar'
import { findSomeone, type LineupMember, type LineupState } from '../lib/lineup'
import { ATTENDANCE_WORDS } from '../lib/attendance-words'
import { useTranslation } from 'react-i18next'

const PILL: Record<LineupState, string> = {
  ATTENDING: 'bg-green/12 border-green/45 text-green-ink',
  MAYBE: 'bg-gold/20 border-gold/55 text-gold-ink',
  NOT_RESPONDED: 'bg-muted border-border text-muted-foreground',
  ABSENT: 'bg-red/10 border-red/35 text-red-ink',
}

const CHIP =
  'relative flex shrink-0 max-w-full items-center gap-1 whitespace-nowrap rounded-full border py-0.5 pl-0.5 pr-2.5 text-small font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

interface MemberChipProps {
  member: LineupMember
  /** Fires with the member's own id — a teammate's answer is editable from here (ADR-0003). */
  onSelect: (userId: string) => void
}

export function MemberChip({ member, onSelect }: MemberChipProps) {
  const { t } = useTranslation()
  const named = member.isSubstitute
    ? t('memberChip.substitute', { name: member.displayName })
    : member.isSelf
      ? t('memberChip.self', { name: member.displayName })
      : member.displayName
  const who = member.hasAccount === false ? t('member.noAccountName', { name: named }) : named
  return (
    <button
      type="button"
      onClick={() => onSelect(member.userId)}
      // One string for the whole control. Without it the visible first name lands in the accessible
      // name alongside the full one and a screen reader says "Anna Anna Bakker — Going".
      aria-label={t('memberChip.label', { who, word: ATTENDANCE_WORDS[member.state].word })}
      title={t('memberChip.title', { name: member.displayName, word: ATTENDANCE_WORDS[member.state].word })}
      className={`${CHIP} ${PILL[member.state]} ${member.isSelf ? 'shrink-0' : ''}`}
    >
      {member.isSubstitute ? (
        <SubstituteAvatar name={member.displayName} className="size-5 bg-card" />
      ) : (
        <Avatar
          userId={member.userId}
          name={member.displayName}
          size="xs"
          noAccount={member.hasAccount === false}
          photoUrl={member.photoVersion ? teamPhotoUrl(member.userId, member.photoVersion) : undefined}
        />
      )}
      <span aria-hidden className="min-w-0 max-w-[16ch] truncate">{member.chipName}</span>
      {member.isSelf && (
        <span aria-hidden className="shrink-0 text-caption font-bold text-blue">
          {t('memberChip.you')}
        </span>
      )}
      {member.isSubstitute && (
        <span aria-hidden className="shrink-0 text-caption font-bold text-purple-ink">
          {t('memberChip.sub')}
        </span>
      )}
    </button>
  )
}

/** The rest of a crowded run, collapsed. */
export function OverflowChip({
  hidden,
  expanded,
  /** What the run holds, for the accessible name: "3 more going", "2 more out". */
  label,
  onToggle,
}: {
  hidden: number
  expanded: boolean
  label: string
  onToggle: () => void
}) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-label={expanded ? t('memberChip.showFewer', { label }) : t('memberChip.showMore', { count: hidden, label })}
      className={`${CHIP} border-border bg-card pl-2.5 text-muted-foreground`}
    >
      <span aria-hidden>{expanded ? t('memberChip.less') : `+${hidden}`}</span>
    </button>
  )
}

/**
 * A row's required slots with nobody in them, one "+" per slot at chip height. One button for all
 * of them: tapping looks for someone to fill the Position.
 */
export function OpenSlotChip({
  positionLabel,
  openSlots,
  onFind,
}: {
  positionLabel: string
  openSlots: number
  onFind: () => void
}) {
  return (
    <button
      type="button"
      onClick={onFind}
      aria-label={findSomeone(positionLabel)}
      className="tap-band after:-inset-x-1.5 flex flex-wrap items-center gap-1.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {Array.from({ length: openSlots }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className={`flex h-[26px] shrink-0 items-center justify-center rounded-full border-[1.5px] border-dashed border-purple bg-card px-3 text-small font-bold text-purple-ink hover:bg-purple/5`}
        >
          +
        </span>
      ))}
    </button>
  )
}
