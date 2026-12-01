import { useSubstitutes } from '@shared/api/substitutes'
import { SubstituteRosterView } from './SubstituteRosterView'

export function SubstituteRoster() {
  const { data: substitutes, isLoading, error } = useSubstitutes()
  return <SubstituteRosterView substitutes={substitutes} isLoading={isLoading} isError={!!error} />
}
