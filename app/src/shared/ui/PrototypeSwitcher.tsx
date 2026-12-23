/* eslint-disable no-restricted-syntax -- PROTOTYPE dev-only tool, never shown to users */
// PROTOTYPE — throwaway. Floating variant switcher for UI prototypes (see .claude/skills/prototype/UI.md).
import { useEffect, useState } from 'react'

export function usePrototypeVariant(keys: string[]): [string, (k: string) => void] {
  const read = () => {
    const v = new URLSearchParams(window.location.search).get('variant') ?? localStorage.getItem('prototype-variant')
    return v && keys.includes(v) ? v : keys[0]
  }
  const [variant, setVariant] = useState(read)
  const set = (k: string) => {
    const url = new URL(window.location.href)
    url.searchParams.set('variant', k)
    window.history.replaceState(window.history.state, '', url)
    localStorage.setItem('prototype-variant', k)
    window.dispatchEvent(new Event('prototype-variant'))
  }
  // Two mounts on one page (list + detail parts) follow each other.
  useEffect(() => {
    const sync = () => setVariant(read())
    window.addEventListener('prototype-variant', sync)
    return () => window.removeEventListener('prototype-variant', sync)
  })
  return [variant, set]
}

export function PrototypeSwitcher({
  variants,
  current,
  onChange,
}: {
  variants: { key: string; name: string }[]
  current: string
  onChange: (key: string) => void
}) {
  const i = Math.max(0, variants.findIndex((v) => v.key === current))
  const go = (d: number) => onChange(variants[(i + d + variants.length) % variants.length].key)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, [contenteditable]')) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!import.meta.env.DEV) return null
  return (
    <div className="fixed bottom-24 left-1/2 z-[100] flex -translate-x-1/2 items-center gap-1 rounded-full bg-black px-2 py-1.5 text-sm text-white shadow-2xl ring-2 ring-fuchsia-500">
      <button className="rounded-full px-2 hover:bg-white/20" onClick={() => go(-1)} aria-label="Previous variant">
        ←
      </button>
      <span className="whitespace-nowrap px-1 font-mono">
        {variants[i].key} · {variants[i].name}
      </span>
      <button className="rounded-full px-2 hover:bg-white/20" onClick={() => go(1)} aria-label="Next variant">
        →
      </button>
    </div>
  )
}
