import { TeamRequestError, useMyTeamRequest, useSubmitTeamRequest } from '@shared/api/team-requests'
import { RequestTeamView } from './RequestTeamView'

export function RequestTeam({ onOpenCreateTeam }: { onOpenCreateTeam: (prefill?: { code: string; name: string }) => void }) {
  const { data: request, isLoading, isError, refetch } = useMyTeamRequest()
  const submit = useSubmitTeamRequest()

  return (
    <RequestTeamView
      request={request}
      isLoading={isLoading}
      isError={isError}
      onRetry={() => void refetch()}
      isSubmitting={submit.isPending}
      errorCode={submit.error instanceof TeamRequestError ? submit.error.code : null}
      onSubmit={(values) => submit.mutate(values)}
      onOpenCreateTeam={onOpenCreateTeam}
    />
  )
}
