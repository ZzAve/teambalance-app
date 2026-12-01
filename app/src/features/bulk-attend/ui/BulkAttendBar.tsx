import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import type { Event } from '@shared/api/events'
import { useBulkAttend, useBulkUndo } from '@shared/api/attendances'
import { useCurrentUser } from '@shared/api/auth'
import { groupByType } from '../lib/group-by-type'
import { batchToastMessage } from '../lib/batch-toast-message'
import { BulkAttendBarView } from './BulkAttendBarView'

interface BulkAttendBarProps {
  /** The shown, unanswered, future events — computed by the page from its filtered list. */
  events: Event[]
}

export function BulkAttendBar({ events }: BulkAttendBarProps) {
  const { t } = useTranslation()
  const userId = useCurrentUser()?.id ?? null
  const [pendingTypeId, setPendingTypeId] = useState<string | null>(null)
  const bulkAttend = useBulkAttend()
  const bulkUndo = useBulkUndo()

  if (!userId) return null

  const groups = groupByType(events)

  const handleAttend = (typeId: string) => {
    const group = groups.find((candidate) => candidate.typeId === typeId)
    if (!group) return

    setPendingTypeId(typeId)
    bulkAttend.mutate(
      { userId, eventIds: group.events.map((event) => event.id) },
      {
        onSettled: () => setPendingTypeId(null),
        onSuccess: (createdEventIds) => {
          const message = batchToastMessage(createdEventIds.length, group.events.length, group.typeName)
          if (createdEventIds.length === 0) {
            toast(message)
            return
          }
          toast(message, {
            action: {
              label: t('bulkToast.undo'),
              onClick: () => bulkUndo.mutate({ userId, eventIds: createdEventIds }),
            },
          })
        },
      },
    )
  }

  return <BulkAttendBarView groups={groups} onAttend={handleAttend} pendingTypeId={pendingTypeId} />
}
