export function isDemoFlag(value: string | undefined) {
  return value === 'true'
}

export const IS_DEMO_BUILD = isDemoFlag(import.meta.env.VITE_DEMO)
