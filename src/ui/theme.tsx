import { useSyncExternalStore } from 'react'
import type { Motion, Theme } from '../types'
import { setState, useStore } from '../store'
import { fromKey } from '../dates'

export const THEMES: { value: Theme; label: string; sub: string; swatch: [string, string, string] }[] = [
  { value: 'moonlight', label: 'Moonlight', sub: 'Deep navy, electric blue and cyan', swatch: ['#0c0f1d', '#1a6aff', '#5fcfdf'] },
  { value: 'darkhour', label: 'Dark Hour', sub: 'Midnight green under a sickly moon', swatch: ['#050c08', '#1f9a5a', '#8dffb0'] },
  { value: 'crimson', label: 'Crimson', sub: 'Black cherry with hot pink highlights', swatch: ['#12060c', '#d6185a', '#ff7aa8'] },
  { value: 'daylight', label: 'Daylight', sub: 'Pale sky with navy ink', swatch: ['#e8f0fb', '#1a6aff', '#0c0f1d'] },
]

export const THEME_COLOR: Record<Theme, string> = {
  moonlight: '#0c0f1d',
  darkhour: '#050c08',
  crimson: '#12060c',
  daylight: '#e8f0fb',
}

export function timeOfDay(d = new Date()): string {
  const h = d.getHours()
  if (h === 0) return 'Dark Hour'
  if (h < 5) return 'Late Night'
  if (h < 8) return 'Early Morning'
  if (h < 11) return 'Morning'
  if (h < 13) return 'Lunchtime'
  if (h < 15) return 'Afternoon'
  if (h < 18) return 'After School'
  return 'Evening'
}

export type MoonInfo = { phase: number; illumination: number; name: string }

export function moonPhase(dateKey: string): MoonInfo {
  const d = fromKey(dateKey)
  d.setHours(12)
  const synodic = 29.530588853
  const ref = Date.UTC(2000, 0, 6, 18, 14)
  const days = (d.getTime() - ref) / 86400000
  const phase = (((days % synodic) + synodic) % synodic) / synodic
  const illumination = (1 - Math.cos(phase * 2 * Math.PI)) / 2
  const names = ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent']
  return { phase, illumination, name: names[Math.round(phase * 8) % 8] }
}

export function MoonIcon(props: { dateKey: string; size?: number }) {
  const { phase } = moonPhase(props.dateKey)
  const size = props.size ?? 38
  const r = size / 2 - 1
  const c = size / 2
  const waxing = phase < 0.5
  const k = Math.cos(phase * 2 * Math.PI)
  const rx = Math.abs(k) * r
  const lit = `M ${c} ${c - r} A ${r} ${r} 0 0 ${waxing ? 1 : 0} ${c} ${c + r} A ${rx} ${r} 0 0 ${(waxing ? k > 0 : k < 0) ? 0 : 1} ${c} ${c - r} Z`
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="moon-icon" aria-hidden="true">
      <circle cx={c} cy={c} r={r} fill="var(--moon-dark)" />
      <path d={lit} fill="var(--moon-lit)" />
      <circle cx={c} cy={c} r={r} fill="none" stroke="var(--line)" strokeWidth={1} />
    </svg>
  )
}

let wipeToken = 0
const wipeListeners = new Set<() => void>()

export function triggerWipe() {
  wipeToken++
  wipeListeners.forEach((l) => l())
}

export function useWipeToken(): number {
  return useSyncExternalStore(
    (l) => {
      wipeListeners.add(l)
      return () => wipeListeners.delete(l)
    },
    () => wipeToken,
  )
}

export function ThemePicker() {
  const theme = useStore((s) => s.settings.theme)
  return (
    <div className="theme-grid">
      {THEMES.map((t) => (
        <button
          key={t.value}
          className={`theme-card ${theme === t.value ? 'on' : ''}`}
          onClick={() => {
            if (t.value !== theme) {
              triggerWipe()
              window.setTimeout(() => setState((s) => void (s.settings.theme = t.value)), 260)
            }
          }}
        >
          <span className="theme-swatch">
            {t.swatch.map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </span>
          <span className="theme-name">{t.label}</span>
          <span className="theme-sub">{t.sub}</span>
        </button>
      ))}
    </div>
  )
}

export function MotionPicker() {
  const motion = useStore((s) => s.settings.motion)
  const opts: { value: Motion; label: string }[] = [
    { value: 'full', label: 'Full' },
    { value: 'quick', label: 'Quick' },
    { value: 'off', label: 'Off' },
  ]
  return (
    <div className="segmented">
      {opts.map((o) => (
        <button key={o.value} className={motion === o.value ? 'on' : ''} onClick={() => setState((s) => void (s.settings.motion = o.value))}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
