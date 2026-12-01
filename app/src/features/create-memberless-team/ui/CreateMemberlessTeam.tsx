import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useCreateMemberlessTeam, type CreateTeamError } from '@shared/api/teams'
import { CreateMemberlessTeamView } from './CreateMemberlessTeamView'

export function CreateMemberlessTeam() {
  const queryClient = useQueryClient()
  const createTeam = useCreateMemberlessTeam()
  const [createdName, setCreatedName] = useState<string | null>(null)

  return (
    <CreateMemberlessTeamView
      isPending={createTeam.isPending}
      error={createTeam.error as CreateTeamError | null}
      createdName={createdName}
      onSubmit={({ name, slug }) =>
        createTeam.mutate(
          { name, slug },
          {
            onSuccess: (team) => {
              setCreatedName(team.name)
              queryClient.invalidateQueries({ queryKey: ['platform', 'teams'] })
            },
          },
        )
      }
    />
  )
}
