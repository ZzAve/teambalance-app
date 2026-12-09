import { useState } from 'react'
import type { Position } from '@shared/api/positions'
import {
  PositionError,
  useCreatePosition,
  useDeletePosition,
  usePositionUsage,
  usePositions,
  useRenamePosition,
  useSetPositionKind,
} from '@shared/api/positions'
import { ManagePositionsView } from './ManagePositionsView'

export function ManagePositions() {
  const { data: positions, isLoading, error, refetch } = usePositions()
  const createPosition = useCreatePosition()
  const renamePosition = useRenamePosition()
  const setPositionKind = useSetPositionKind()
  const deletePosition = useDeletePosition()
  // The delete dialog's target, lifted here only so its usage can be fetched — the dialog itself
  // stays the View's own local state.
  const [usageTarget, setUsageTarget] = useState<Position | null>(null)
  const { data: usage } = usePositionUsage(usageTarget?.id ?? null)

  const activeError = [
    createPosition.error,
    renamePosition.error,
    setPositionKind.error,
    deletePosition.error,
  ].find(
    (e): e is PositionError => e instanceof PositionError,
  )

  const isSaving =
    createPosition.isPending ||
    renamePosition.isPending ||
    setPositionKind.isPending ||
    deletePosition.isPending

  return (
    <ManagePositionsView
      positions={positions}
      usage={usageTarget ? usage : undefined}
      onConfirmTargetChange={setUsageTarget}
      isLoading={isLoading}
      isError={!!error}
      onRetry={() => void refetch()}
      isSaving={isSaving}
      errorCode={activeError?.code ?? null}
      onCreate={(label) => createPosition.mutate({ label })}
      onRename={(id, label) => renamePosition.mutate({ id, label })}
      onSetKind={(id, kind) => setPositionKind.mutate({ id, kind })}
      onDelete={(position) => deletePosition.mutate({ id: position.id })}
    />
  )
}
