import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from 'react-i18next'
import type { Event } from '@shared/api/events'
import { useBulkAttend, useBulkUndo } from '@shared/api/attendances'
import { useCurrentMemberId } from '@shared/api/auth'
import { groupByType } from '../lib/group-by-type'
import { batchToastMessage } from '../lib/batch-toast-message'
import { BulkAttendBarView } from './BulkAttendBarView'

interface BulkAttendBarProps {
  /** The shown, unanswered, future events — computed by the page from its filtered list. */
  events: Event[]
}

/**
 * One mutation serves every button, so the toast policy lives in one place. Every button is disabled
 * while a batch is in flight: TanStack Query runs per-call `mutate()` callbacks only for the latest
 * call, so a second batch started meanwhile would drop the first one's Undo toast.
 *
 * Undo is handed the ids the *server* reported creating, never the ids sent — a race may have filled
 * one since the list loaded, and undoing an id we did not create would delete a real answer. That is
 * the whole reason the endpoint returns them.
 */
export function BulkAttendBar({ events }: BulkAttendBarProps) {
  const { t } = useTranslation()
  const userId = useCurrentMemberId()
  const bulkAttend = useBulkAttend()
  const bulkUndo = useBulkUndo()
  const [pendingTypeId, setPendingTypeId] = useState<string | null>(null)

  if (!userId) return null

  const groups = groupByType(events)

  const handleAttend = (typeId: string) => {
    const group = groups.find((candidate) => candidate.typeId === typeId)
    if (!group) return

    setPendingTypeId(typeId)
    bulkAttend.mutate(
      { userId, eventIds: group.events.map((event) => event.id) },
      {
        onSuccess: (createdEventIds) => {
          const message = batchToastMessage(createdEventIds.length, group.events.length, group.typeName)
          if (createdEventIds.length === 0) {
            // Nothing was created, so there is nothing for Undo to remove — offering it would be a
            // button that does nothing.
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

  return (
    <BulkAttendBarView
      groups={groups}
      onAttend={handleAttend}
      pending={bulkAttend.isPending}
      pendingTypeId={pendingTypeId}
    />
  )
}
