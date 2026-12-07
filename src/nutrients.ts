import type { Nutrients, NutrientKey, Portion, Sex } from './types'

export type NutrientInfo = {
  key: NutrientKey
  label: string
  unit: string
  kind: 'macro' | 'limit' | 'target'
  target?: (sex: Sex, kcal: number) => number
}

export const NUTRIENTS: NutrientInfo[] = [
  { key: 'kcal', label: 'Calories', unit: 'kcal', kind: 'macro' },
  { key: 'protein', label: 'Protein', unit: 'g', kind: 'macro' },
  { key: 'carbs', label: 'Carbs', unit: 'g', kind: 'macro' },
  { key: 'fat', label: 'Fat', unit: 'g', kind: 'macro' },
  { key: 'fiber', label: 'Fiber', unit: 'g', kind: 'target', target: (_s, kcal) => Math.round((kcal / 1000) * 14) },
  { key: 'sugar', label: 'Sugar', unit: 'g', kind: 'limit', target: () => 50 },
  { key: 'satFat', label: 'Saturated fat', unit: 'g', kind: 'limit', target: (_s, kcal) => Math.round((kcal * 0.1) / 9) },
  { key: 'sodium', label: 'Sodium', unit: 'mg', kind: 'limit', target: () => 2300 },
  { key: 'cholesterol', label: 'Cholesterol', unit: 'mg', kind: 'limit', target: () => 300 },
  { key: 'potassium', label: 'Potassium', unit: 'mg', kind: 'target', target: (s) => (s === 'male' ? 3400 : 2600) },
  { key: 'calcium', label: 'Calcium', unit: 'mg', kind: 'target', target: () => 1000 },
  { key: 'iron', label: 'Iron', unit: 'mg', kind: 'target', target: (s) => (s === 'male' ? 8 : 18) },
  { key: 'magnesium', label: 'Magnesium', unit: 'mg', kind: 'target', target: (s) => (s === 'male' ? 420 : 320) },
  { key: 'vitC', label: 'Vitamin C', unit: 'mg', kind: 'target', target: (s) => (s === 'male' ? 90 : 75) },
  { key: 'vitD', label: 'Vitamin D', unit: 'µg', kind: 'target', target: () => 15 },
  { key: 'vitA', label: 'Vitamin A', unit: 'µg', kind: 'target', target: (s) => (s === 'male' ? 900 : 700) },
  { key: 'caffeine', label: 'Caffeine', unit: 'mg', kind: 'limit', target: () => 400 },
  { key: 'alcohol', label: 'Alcohol', unit: 'g', kind: 'limit', target: (s) => (s === 'male' ? 28 : 14) },
]

export const NUTRIENT_BY_KEY = Object.fromEntries(NUTRIENTS.map((n) => [n.key, n])) as Record<NutrientKey, NutrientInfo>

export function portionNutrients(p: Pick<Portion, 'food' | 'grams'>): Nutrients {
  const out: Nutrients = {}
  const f = p.grams / 100
  for (const k in p.food.per100) {
    const key = k as NutrientKey
    const v = p.food.per100[key]
    if (v != null) out[key] = v * f
  }
  return out
}

export function sumNutrients(list: Nutrients[]): Nutrients {
  const out: Nutrients = {}
  for (const n of list) {
    for (const k in n) {
      const key = k as NutrientKey
      out[key] = (out[key] ?? 0) + (n[key] ?? 0)
    }
  }
  return out
}

export function totalOf(portions: Pick<Portion, 'food' | 'grams'>[]): Nutrients {
  return sumNutrients(portions.map(portionNutrients))
}

export function fmt(n: number | undefined, digits = 0): string {
  if (n == null || Number.isNaN(n)) return '–'
  return n.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 })
}

export function fmtNutrient(key: NutrientKey, v: number | undefined): string {
  const info = NUTRIENT_BY_KEY[key]
  const digits = info.unit === 'g' && (v ?? 0) < 10 ? 1 : 0
  return `${fmt(v, digits)}${info.unit === 'kcal' ? '' : ' ' + info.unit}`
}

export function describePortion(p: Pick<Portion, 'qty' | 'servingLabel' | 'grams' | 'food'>): string {
  const qty = Number.isInteger(p.qty) ? String(p.qty) : p.qty.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
  if (p.servingLabel === 'g') return `${Math.round(p.grams)} g`
  if (p.servingLabel === 'oz') return `${qty} oz`
  const label = p.servingLabel.replace(/^1\s+/, '')
  const grams = p.food.gramsKnown && !(p.qty === 1 && /\d\s*(g|ml)\b/i.test(label)) ? ` · ${Math.round(p.grams)} g` : ''
  return `${qty} × ${label}${grams}`
}
