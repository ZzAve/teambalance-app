import { useThemeStore } from '@shared/theme/theme-store'
import { ThemeToggleView } from './ThemeToggleView'

export function ThemeToggle() {
  const preference = useThemeStore((state) => state.preference)
  const setPreference = useThemeStore((state) => state.setPreference)

  return <ThemeToggleView value={preference} onChange={setPreference} />
}
