export const VIEWPORTS = {
  xs: { width: 360, height: 780, type: 'mobile' },
  sm: { width: 640, height: 960, type: 'tablet' },
  md: { width: 768, height: 1024, type: 'tablet' },
  lg: { width: 1024, height: 768, type: 'desktop' },
  xl: { width: 1280, height: 800, type: 'desktop' },
} as const

export type ViewportKey = keyof typeof VIEWPORTS

export const allModes = {
  xs: { viewport: VIEWPORTS.xs.width },
  xsDark: { theme: 'dark', viewport: VIEWPORTS.xs.width },
  xl: { viewport: VIEWPORTS.xl.width },
  xsNl: { locale: 'nl', viewport: VIEWPORTS.xs.width },
} as const

export const pageModes = { xsDark: allModes.xsDark, xl: allModes.xl } as const

export const dutchMode = { xsNl: allModes.xsNl } as const

export const darkMode = { xsDark: allModes.xsDark } as const
