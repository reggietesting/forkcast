import { useMemo, useState, type ReactNode } from 'react'
import type { Meal, Nutrients, Portion } from '../../types'
import { fmt, portionNutrients } from '../../nutrients'
import { Card, Progress, SheetPage } from '../../ui/kit'
import { closeSheet } from '../../ui/nav'
import { MacroDots, PortionEditor, SourceBadge } from '../../screens/FoodDetail'

export function mealForNow(): Meal {
  const d = new Date()
  const mins = d.getHours() * 60 + d.getMinutes()
  if (mins < 630) return 'breakfast'
  if (mins < 900) return 'lunch'
  if (mins < 1260) return 'dinner'
  return 'snacks'
}

export function toPortion(p: Portion): Portion {
  return { food: p.food, grams: p.grams, servingLabel: p.servingLabel, qty: p.qty }
}

export function scalePortion(p: Portion, m: number): Portion {
  return { food: p.food, grams: p.grams * m, servingLabel: p.servingLabel, qty: Math.round(p.qty * m * 100) / 100 }
}

export function PortionSheet(props: { title: string; initial: Portion; saveLabel?: string; onSave: (p: Portion) => void }) {
  const [p, setP] = useState<Portion>(props.initial)
  const n = useMemo(() => portionNutrients(p), [p])
  return (
    <SheetPage
      title={props.title}
      footer={
        <button
          className="btn primary block"
          disabled={!(p.grams > 0)}
          onClick={() => {
            props.onSave(p)
            closeSheet()
          }}
        >
          {props.saveLabel ?? 'Save'}
        </button>
      }
    >
      <div className="plan-food-name">
        {p.food.name}
        <SourceBadge food={p.food} />
      </div>
      <Card className="hero">
        <PortionEditor value={p} onChange={setP} />
        <div className="plan-portion-sum">
          <div className="plan-sum">
            <span className="big-num">{fmt(n.kcal)}</span>
            <span className="label-xs">kcal</span>
          </div>
          <MacroDots n={n} />
        </div>
      </Card>
    </SheetPage>
  )
}

export function MacroBars(props: { n: Nutrients; target: { kcal: number; protein: number; carbs: number; fat: number } }) {
  const rows: { label: string; key: 'kcal' | 'protein' | 'carbs' | 'fat'; color: string; unit: string }[] = [
    { label: 'Calories', key: 'kcal', color: 'var(--accent)', unit: 'kcal' },
    { label: 'Protein', key: 'protein', color: 'var(--protein)', unit: 'g' },
    { label: 'Carbs', key: 'carbs', color: 'var(--carbs)', unit: 'g' },
    { label: 'Fat', key: 'fat', color: 'var(--fat)', unit: 'g' },
  ]
  return (
    <div className="plan-bars">
      {rows.map((r) => {
        const v = props.n[r.key] ?? 0
        const max = props.target[r.key]
        return (
          <div key={r.key}>
            <div className="macro-line">
              <span style={{ fontWeight: 600 }}>{r.label}</span>
              <span className="num muted">
                {fmt(v)} / {fmt(max)} {r.unit}
              </span>
            </div>
            <Progress value={v} max={max} color={r.color} over={r.key === 'kcal' ? 'bad' : undefined} />
          </div>
        )
      })}
    </div>
  )
}

export function Stepper(props: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; label?: ReactNode }) {
  const step = props.step ?? 1
  const min = props.min ?? step
  const max = props.max ?? 99
  const round = (v: number) => Math.round(v * 100) / 100
  return (
    <div className="plan-stepper">
      <button className="icon-btn" aria-label="Less" disabled={props.value <= min} onClick={() => props.onChange(round(Math.max(min, props.value - step)))}>
        −
      </button>
      <div className="plan-stepper-val num">
        {fmt(props.value, 2)}
        {props.label && <span className="plan-stepper-unit">{props.label}</span>}
      </div>
      <button className="icon-btn" aria-label="More" disabled={props.value >= max} onClick={() => props.onChange(round(Math.min(max, props.value + step)))}>
        +
      </button>
    </div>
  )
}

export const IconCheck = () => (
  <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="square" strokeLinejoin="miter">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)

export const IconClose = () => (
  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="square">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
)

export const IconShare = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="square" strokeLinejoin="miter">
    <path d="M12 3v12M7.5 7.5L12 3l4.5 4.5" />
    <path d="M5 12v9h14v-9" />
  </svg>
)
