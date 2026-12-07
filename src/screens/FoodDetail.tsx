import { useMemo, useState } from 'react'
import type { DiaryEntry, Food, Meal, Portion } from '../types'
import { NUTRIENTS, fmt, fmtNutrient, portionNutrients } from '../nutrients'
import { SheetPage, NumberField, Segmented, Card, Row } from '../ui/kit'
import { closeSheet, toast } from '../ui/nav'
import { IconStar } from '../ui/icons'
import { logPortion, removeEntry, toggleFavorite, updateEntry } from '../actions'
import { useStore } from '../store'

export const MEALS: { value: Meal; label: string }[] = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snacks', label: 'Snacks' },
]

export function unitOptions(food: Food): { label: string; grams: number }[] {
  const opts = food.servings.map((s) => ({ label: s.label, grams: s.grams }))
  if (food.gramsKnown) {
    opts.push({ label: 'g', grams: 1 })
    opts.push({ label: 'oz', grams: 28.3495 })
  }
  if (!opts.length) opts.push({ label: 'g', grams: 1 })
  return opts
}

export function defaultPortion(food: Food): Portion {
  const s = food.servings[0]
  if (s) return { food, grams: s.grams, servingLabel: s.label, qty: 1 }
  return { food, grams: 100, servingLabel: 'g', qty: 100 }
}

export function SourceBadge(props: { food: Food }) {
  const map: Record<Food['source'], string> = { local: 'USDA', usda: 'USDA', off: 'OFF', custom: 'MINE', recipe: 'RECIPE', quick: 'QUICK' }
  return <span className="badge-src">{map[props.food.source]}</span>
}

export function MacroDots(props: { n: ReturnType<typeof portionNutrients> }) {
  return (
    <span className="macro-dots">
      <span>
        <i className="dot" style={{ background: 'var(--protein)' }} />
        {fmt(props.n.protein)}p
      </span>
      <span>
        <i className="dot" style={{ background: 'var(--carbs)' }} />
        {fmt(props.n.carbs)}c
      </span>
      <span>
        <i className="dot" style={{ background: 'var(--fat)' }} />
        {fmt(props.n.fat)}f
      </span>
    </span>
  )
}

export function NutritionTable(props: { n: ReturnType<typeof portionNutrients>; showAll?: boolean }) {
  const [all, setAll] = useState(!!props.showAll)
  const list = NUTRIENTS.filter((x) => x.key !== 'kcal' && (all || ['protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium', 'satFat'].includes(x.key)))
  return (
    <div className="nutr-table">
      {list.map((x) => (
        <Row key={x.key} title={<span style={{ fontWeight: 500 }}>{x.label}</span>} right={props.n[x.key] == null ? <span className="muted">–</span> : fmtNutrient(x.key, props.n[x.key])} />
      ))}
      <button className="link" onClick={() => setAll(!all)}>
        {all ? 'Show less' : 'Show vitamins & minerals'}
      </button>
    </div>
  )
}

export function PortionEditor(props: { value: Portion; onChange: (p: Portion) => void }) {
  const { food } = props.value
  const opts = unitOptions(food)
  const current = opts.find((o) => o.label === props.value.servingLabel) ?? opts[0]
  return (
    <div className="serving-picker">
      <NumberField
        label="Amount"
        value={props.value.qty}
        onChange={(v) => {
          const qty = v ?? 0
          props.onChange({ ...props.value, qty, grams: qty * current.grams })
        }}
      />
      <label className="field" style={{ flex: 1.6 }}>
        <span className="field-label">Unit</span>
        <select
          className="plain"
          value={current.label}
          onChange={(e) => {
            const o = opts.find((x) => x.label === e.target.value)!
            const qty = o.label === 'g' ? Math.round(props.value.grams) : o.label === 'oz' ? Math.round((props.value.grams / o.grams) * 10) / 10 : 1
            props.onChange({ ...props.value, servingLabel: o.label, qty, grams: qty * o.grams })
          }}
        >
          {opts.map((o) => (
            <option key={o.label} value={o.label}>
              {o.label === 'g' ? 'grams' : o.label === 'oz' ? 'ounces' : `${o.label}${food.gramsKnown ? ` (${Math.round(o.grams)} g)` : ''}`}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

export function FoodDetail(props: {
  food: Food
  date: string
  meal: Meal
  entry?: DiaryEntry
  initial?: Portion
  onPick?: (p: Portion, meal: Meal) => void
  pickLabel?: string
}) {
  const [portion, setPortion] = useState<Portion>(
    props.entry ? { food: props.entry.food, grams: props.entry.grams, servingLabel: props.entry.servingLabel, qty: props.entry.qty } : props.initial ?? defaultPortion(props.food),
  )
  const [meal, setMeal] = useState<Meal>(props.entry?.meal ?? props.meal)
  const fav = useStore((s) => s.favorites.includes(props.food.id))
  const n = useMemo(() => portionNutrients(portion), [portion])
  const kcal = n.kcal ?? 0
  const pcal = (n.protein ?? 0) * 4
  const ccal = (n.carbs ?? 0) * 4
  const fcal = (n.fat ?? 0) * 9
  const tot = pcal + ccal + fcal || 1

  const submit = () => {
    if (portion.grams <= 0) return
    if (props.onPick) {
      props.onPick(portion, meal)
      closeSheet()
      return
    }
    if (props.entry) {
      updateEntry(props.entry.id, { ...portion, meal })
      toast('Updated')
    } else {
      logPortion(props.date, meal, portion)
      toast(`Added to ${MEALS.find((m) => m.value === meal)!.label}`)
    }
    closeSheet()
  }

  return (
    <SheetPage
      title={props.entry ? 'Edit entry' : 'Add food'}
      right={
        props.food.source !== 'quick' && (
          <button className="link" style={{ color: fav ? 'var(--warn)' : 'var(--muted)' }} onClick={() => toggleFavorite(props.food.id)} aria-label="Favorite">
            <IconStar filled={fav} />
          </button>
        )
      }
      footer={
        <div className="btn-row">
          {props.entry && (
            <button
              className="btn danger"
              onClick={() => {
                removeEntry(props.entry!.id)
                toast('Removed')
                closeSheet()
              }}
            >
              Delete
            </button>
          )}
          <button className="btn primary" onClick={submit} disabled={portion.grams <= 0}>
            {props.onPick ? props.pickLabel ?? 'Add' : props.entry ? 'Save' : 'Add to diary'}
          </button>
        </div>
      }
    >
      <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4 }}>{props.food.name}</h2>
      <div className="muted small" style={{ marginBottom: 14 }}>
        {props.food.brand ?? ''}
        <SourceBadge food={props.food} />
      </div>
      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div>
            <div className="big-num">{fmt(kcal)}</div>
            <div className="label-xs">calories</div>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', height: 10, borderRadius: 5, overflow: 'hidden', background: 'var(--track)', marginBottom: 8 }}>
              <div style={{ width: `${(pcal / tot) * 100}%`, background: 'var(--protein)' }} />
              <div style={{ width: `${(ccal / tot) * 100}%`, background: 'var(--carbs)' }} />
              <div style={{ width: `${(fcal / tot) * 100}%`, background: 'var(--fat)' }} />
            </div>
            <div className="grid3 small">
              <div>
                <b>{fmt(n.protein, 1)}g</b>
                <div className="muted">Protein</div>
              </div>
              <div>
                <b>{fmt(n.carbs, 1)}g</b>
                <div className="muted">Carbs</div>
              </div>
              <div>
                <b>{fmt(n.fat, 1)}g</b>
                <div className="muted">Fat</div>
              </div>
            </div>
          </div>
        </div>
      </Card>
      <Card>
        <PortionEditor value={portion} onChange={setPortion} />
        {!props.onPick || props.pickLabel ? (
          <Segmented value={meal} options={MEALS.map((m) => ({ value: m.value, label: m.label }))} onChange={setMeal} />
        ) : null}
      </Card>
      <Card title="Nutrition">
        <NutritionTable n={n} />
      </Card>
    </SheetPage>
  )
}
