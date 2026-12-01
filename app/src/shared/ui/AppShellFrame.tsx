import { createContext, use, useMemo, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'

export const APP_COLUMN = 'mx-auto max-w-2xl px-4'

interface PageHeaderSlot {
  /** The header element a page's PageHeader portals its back link, title and actions into. */
  slot: HTMLElement | null
  /** A nested page (one with a back link) hides the monogram and the team chip while it is mounted. */
  setNested: (nested: boolean) => void
}

const PageHeaderSlotContext = createContext<PageHeaderSlot | null>(null)

/** The app header's page slot, or null outside the frame. Read by the PageHeader widget. */
export function usePageHeaderSlot() {
  return use(PageHeaderSlotContext)
}

interface AppShellFrameProps {
  /** Top-right identity slot — the live TeamSwitcher in the app, a prop-only view in a story. */
  teamSwitcher: ReactNode
  /** Sits under the header and outside <main> so it stays put on every screen (ADR-0024 §4). */
  banner?: ReactNode
  /** The fixed tab bar. Omitted on the sign-in routes, where no tab leads anywhere. */
  nav?: ReactNode
  /** The same tabs for the sidebar. When given, from `lg` up the sidebar (wordmark, team switcher, these tabs) replaces the tab bar and the header's monogram and team chip. */
  sideNav?: ReactNode
  /** From `lg` up, drop the main column's `max-w-2xl` cap so the page can use the width next to the sidebar (the season grid). The header row keeps the cap, so the title lines up with other pages. */
  wide?: boolean
  children: ReactNode
}

export function AppShellFrame({ teamSwitcher, banner, nav, sideNav, wide, children }: AppShellFrameProps) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const [nested, setNested] = useState(false)
  const pageHeader = useMemo(() => ({ slot, setNested }), [slot])
  const lgHidden = sideNav ? 'lg:hidden' : ''
  const lgWide = wide ? 'lg:max-w-none' : ''

  return (
    // min-h-dvh (not min-h-screen/100vh) so the layout measures the *visible* viewport on mobile —
    // the dynamic unit accounts for browser chrome and pairs with viewport-fit=cover.
    <div className="min-h-dvh bg-background">
      {sideNav && (
        <aside
          className="fixed inset-y-0 left-0 z-50 hidden w-60 flex-col gap-4 border-r border-border/40 bg-card/88 px-3 py-4 backdrop-blur-lg lg:flex"
          style={{ paddingLeft: 'max(0.75rem, env(safe-area-inset-left))' }}
        >
          <Link to="/" aria-label="TeamBalance" className="px-3 py-1">
            <span aria-hidden="true" className="font-display text-title font-bold text-blue">
              Team<span className="text-green">Balance</span>
            </span>
          </Link>
          <div className="flex px-1">{teamSwitcher}</div>
          {sideNav}
        </aside>
      )}
      <div className={sideNav ? 'lg:pl-60' : undefined}>
        <header
          data-app-chrome="header"
          className="sticky top-0 z-40 h-[var(--header-height)] border-b border-border/40 bg-card/88 backdrop-blur-lg"
          style={{ paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}
        >
          <div className="mx-auto flex h-full max-w-2xl items-center gap-2 px-2">
            {!nested && (
              <Link
                to="/"
                aria-label="TeamBalance"
                className={`flex h-11 w-11 shrink-0 items-center justify-center md:w-auto md:px-2 ${lgHidden}`}
              >
                {/* Nudged down like a top-level PageHeader title, so the two Grandstander words share a baseline. */}
                <span aria-hidden="true" className="relative top-[0.1em] hidden font-display text-title font-bold text-blue md:inline">
                  Team<span className="text-green">Balance</span>
                </span>
                {/* public/tb-monogram.svg drawn with theme tokens instead of its literal hexes, so the
                    tile and the letters follow .dark; keep the paths in step with that file. */}
                <svg viewBox="0 0 512 512" aria-hidden="true" className="h-8 w-8 rounded-sm md:hidden">
                  <rect width="512" height="512" fill="var(--color-background)" />
                  <g transform="translate(2 0)" fill="none" strokeWidth="34" strokeLinecap="round" strokeLinejoin="round">
                    <g stroke="var(--color-blue)">
                      <path d="M133 155H233" />
                      <path d="M183 155V357" />
                    </g>
                    <g stroke="var(--color-green)">
                      <path d="M285 155V357" />
                      <path d="M285 155H322A47.5 47.5 0 0 1 322 250H285" />
                      <path d="M285 250H322A53.5 53.5 0 0 1 322 357H285" />
                    </g>
                  </g>
                </svg>
              </Link>
            )}
            <div ref={setSlot} className="flex min-w-0 flex-1 items-center gap-2" />
            {!nested && <div className={`shrink-0 pr-2 ${lgHidden}`}>{teamSwitcher}</div>}
          </div>
        </header>
        {banner}
        {/* Bottom padding clears the fixed nav (~6rem) plus the home-indicator inset, so the last
            row of content is never hidden behind the bar on notched devices. Without a nav only the
            normal py-6 gap and the inset remain. */}
        <main
          className={`${APP_COLUMN} ${lgWide} py-6 ${nav ? 'pb-[calc(6rem+env(safe-area-inset-bottom))]' : 'pb-[calc(1.5rem+env(safe-area-inset-bottom))]'} ${sideNav ? 'lg:pb-[calc(1.5rem+env(safe-area-inset-bottom))]' : ''}`}
        >
          <PageHeaderSlotContext value={pageHeader}>{children}</PageHeaderSlotContext>
        </main>
      </div>
      {nav && <div className={lgHidden}>{nav}</div>}
    </div>
  )
}
