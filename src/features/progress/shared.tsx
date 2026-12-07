import { fromKey, today } from '../../dates'
import type { GoalMode } from '../../types'

export function signed(n: number, digits = 1): string {
  const r = Number(n.toFixed(digits))
  if (r === 0) return (0).toFixed(digits)
  return `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(digits)}`
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10
}

export function dateWithYear(key: string): string {
  const d = fromKey(key)
  const sameYear = d.getFullYear() === fromKey(today()).getFullYear()
  return d.toLocaleDateString(undefined, sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })
}

export function changeTone(changeKg: number, mode: GoalMode): 'good' | 'bad' | '' {
  if (mode === 'maintain') return Math.abs(changeKg) <= 0.25 ? 'good' : 'bad'
  if (Math.abs(changeKg) < 0.05) return ''
  const towards = mode === 'cut' ? changeKg < 0 : changeKg > 0
  return towards ? 'good' : 'bad'
}

export function DateField(props: { label: string; value: string; onChange: (v: string) => void; max?: string }) {
  return (
    <label className="field">
      <span className="field-label">{props.label}</span>
      <span className="field-input pg-date">
        <input type="date" value={props.value} max={props.max ?? today()} onChange={(e) => e.target.value && props.onChange(e.target.value)} />
      </span>
    </label>
  )
}
