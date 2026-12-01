import {
  TeamRequestError,
  useApproveTeamRequest,
  useRejectTeamRequest,
  useTeamRequests,
} from '@shared/api/team-requests'
import { TeamRequestsView } from './TeamRequestsView'

export function TeamRequests() {
  const { data, isLoading, error } = useTeamRequests()
  const approve = useApproveTeamRequest()
  const reject = useRejectTeamRequest()

  if (error instanceof TeamRequestError && error.code === 'FORBIDDEN') return null

  const failure = [approve.error, reject.error].find((e): e is TeamRequestError => e instanceof TeamRequestError)

  return (
    <TeamRequestsView
      requests={data}
      isLoading={isLoading}
      isError={!!error}
      isSaving={approve.isPending || reject.isPending}
      errorCode={failure?.code ?? null}
      onApprove={(r) => {
        reject.reset()
        approve.mutate({ id: r.id })
      }}
      onReject={(r, reason) => {
        approve.reset()
        reject.mutate({ id: r.id, reason })
      }}
    />
  )
}
