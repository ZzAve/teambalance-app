import { useThemeStore } from '@shared/theme/theme-store'
import { ThemeToggleView } from './ThemeToggleView'

/**
 * The DOM effects belong to `useThemeSync` in the root layout, which is the single writer of the
 * `.dark` class and the theme-color meta.
 */
export function ThemeToggle() {
  const preference = useThemeStore((state) => state.preference)
  const setPreference = useThemeStore((state) => state.setPreference)

  return <ThemeToggleView value={preference} onChange={setPreference} />
}
