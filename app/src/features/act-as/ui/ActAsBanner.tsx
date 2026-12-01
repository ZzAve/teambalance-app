import { useAuthMe } from '@shared/api/auth'
import { goToConsole } from '@shared/api/act-as-redirect'
import { useExitActAs } from '@shared/api/act-as'
import { ActAsBannerView } from './ActAsBannerView'

export function ActAsBanner() {
  const { data: user } = useAuthMe()
  const exitActAs = useExitActAs()

  return (
    <ActAsBannerView
      teamName={user?.actAs?.team.name ?? null}
      isExiting={exitActAs.isPending}
      onExit={() => exitActAs.mutate(undefined, { onSuccess: goToConsole })}
    />
  )
}
