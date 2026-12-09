import { useActAsRecords } from '@shared/api/act-as'
import { ActAsRecordsView } from './ActAsRecordsView'

export function ActAsRecords() {
  const { data: records, isLoading, error, refetch } = useActAsRecords()

  return <ActAsRecordsView records={records} isLoading={isLoading} isError={!!error} onRetry={() => void refetch()} />
}
