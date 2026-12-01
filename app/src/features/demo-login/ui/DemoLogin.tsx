import { useNavigate } from '@tanstack/react-router'
import { useCreateDemoSession } from '@shared/api/demo'
import { resetCacheForNewTenant } from '@shared/api/session-cache'
import { DemoLoginView } from './DemoLoginView'

export function DemoLogin() {
  const navigate = useNavigate()
  const createDemoSession = useCreateDemoSession()

  return (
    <DemoLoginView
      isPending={createDemoSession.isPending}
      isError={createDemoSession.isError}
      onPlay={(persona) =>
        createDemoSession.mutate(persona, {
          onSuccess: () => {
            // The dispatcher route reads /me again and sends the guest to the demo team's events.
            // Every cached read goes, not only /me: the previous user's events must not show.
            void resetCacheForNewTenant()
            void navigate({ to: '/' })
          },
        })
      }
    />
  )
}
