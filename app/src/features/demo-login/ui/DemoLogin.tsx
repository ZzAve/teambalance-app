import { useNavigate } from '@tanstack/react-router'
import { useCreateDemoSession } from '@shared/api/demo'
import { startSignedInSession } from '@shared/api/sign-in'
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
            void startSignedInSession()
            void navigate({ to: '/' })
          },
        })
      }
    />
  )
}
