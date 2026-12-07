import type { Food, NutrientKey, Nutrients, Serving } from '../types'
import { getState } from '../store'

const USDA_IDS: Record<number, NutrientKey> = {
  1008: 'kcal',
  1003: 'protein',
  1004: 'fat',
  1005: 'carbs',
  1079: 'fiber',
  2000: 'sugar',
  1258: 'satFat',
  1093: 'sodium',
  1253: 'cholesterol',
  1092: 'potassium',
  1087: 'calcium',
  1089: 'iron',
  1162: 'vitC',
  1114: 'vitD',
  1106: 'vitA',
  1090: 'magnesium',
  1057: 'caffeine',
  1018: 'alcohol',
}

export class RateLimited extends Error {}

function usdaKey() {
  return getState().settings.usdaKey.trim() || 'DEMO_KEY'
}

function capWords(s: string): string {
  return s
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ')
}

function titleCase(s: string): string {
  if (s !== s.toUpperCase()) return s
  return capWords(s.toLowerCase())
}

type UsdaFood = {
  fdcId: number
  description: string
  dataType: string
  brandName?: string
  brandOwner?: string
  gtinUpc?: string
  servingSize?: number
  servingSizeUnit?: string
  householdServingFullText?: string
  foodNutrients: { nutrientId: number; value: number }[]
  foodMeasures?: { disseminationText: string; gramWeight: number }[]
}

function fromUsda(f: UsdaFood): Food {
  const per100: Nutrients = {}
  for (const n of f.foodNutrients ?? []) {
    const key = USDA_IDS[n.nutrientId]
    if (key && typeof n.value === 'number') per100[key] = n.value
  }
  const servings: Serving[] = []
  const unit = (f.servingSizeUnit ?? '').toLowerCase()
  if (f.servingSize && (unit === 'g' || unit === 'grm' || unit === 'ml' || unit === 'mlt')) {
    const house = f.householdServingFullText?.trim()
    const label = house ? `${titleCase(house).toLowerCase()} (${Math.round(f.servingSize)} ${unit.startsWith('m') ? 'ml' : 'g'})` : `1 serving (${Math.round(f.servingSize)} g)`
    servings.push({ label, grams: f.servingSize })
  }
  for (const m of f.foodMeasures ?? []) {
    if (m.gramWeight > 0 && m.disseminationText && !/quantity not specified/i.test(m.disseminationText)) {
      servings.push({ label: m.disseminationText, grams: m.gramWeight })
    }
  }
  return {
    id: `u:${f.fdcId}`,
    name: titleCase(f.description),
    brand: f.brandName ? titleCase(f.brandName) : f.brandOwner ? titleCase(f.brandOwner) : undefined,
    source: 'usda',
    per100,
    servings,
    gramsKnown: true,
    barcode: f.gtinUpc,
  }
}

export function fuzzify(q: string): string {
  return q
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.replace(/[^\p{L}\p{N}]/gu, '').length >= 4 ? `${w.replace(/[~'’]/g, '')}~` : w))
    .join(' ')
}

export async function searchUsdaBranded(q: string, signal?: AbortSignal, fuzzy = false): Promise<Food[]> {
  const url = new URL('https://api.nal.usda.gov/fdc/v1/foods/search')
  url.searchParams.set('api_key', usdaKey())
  url.searchParams.set('query', fuzzy ? fuzzify(q) : q)
  url.searchParams.set('pageSize', fuzzy ? '50' : '25')
  url.searchParams.set('dataType', 'Branded')
  const r = await fetch(url, { signal })
  if (r.status === 429) throw new RateLimited('USDA rate limit')
  if (!r.ok) throw new Error(`USDA ${r.status}`)
  const j = (await r.json()) as { foods: UsdaFood[] }
  return (j.foods ?? []).map(fromUsda).filter((f) => f.per100.kcal != null)
}

type OffProduct = {
  code?: string
  product_name?: string
  brands?: string | string[]
  serving_size?: string
  serving_quantity?: number | string
  nutriments?: Record<string, number | string | undefined>
}

function num(v: unknown): number | undefined {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? n : undefined
}

function fromOff(p: OffProduct): Food | null {
  const n = p.nutriments ?? {}
  let kcal = num(n['energy-kcal_100g'])
  if (kcal == null) {
    const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g'])
    if (kj != null) kcal = kj / 4.184
  }
  if (kcal == null || !p.product_name) return null
  const g = (k: string, mult = 1) => {
    const v = num(n[`${k}_100g`])
    return v == null ? undefined : v * mult
  }
  const per100: Nutrients = {
    kcal,
    protein: g('proteins'),
    fat: g('fat'),
    carbs: g('carbohydrates'),
    fiber: g('fiber'),
    sugar: g('sugars'),
    satFat: g('saturated-fat'),
    sodium: g('sodium', 1000),
    cholesterol: g('cholesterol', 1000),
    potassium: g('potassium', 1000),
    calcium: g('calcium', 1000),
    iron: g('iron', 1000),
    vitC: g('vitamin-c', 1000),
    vitD: g('vitamin-d', 1000000),
    vitA: g('vitamin-a', 1000000),
    magnesium: g('magnesium', 1000),
    caffeine: g('caffeine', 1000),
    alcohol: g('alcohol', 0.789),
  }
  for (const k in per100) if (per100[k as NutrientKey] == null) delete per100[k as NutrientKey]
  const servings: Serving[] = []
  const sq = num(p.serving_quantity)
  if (sq && sq > 0) servings.push({ label: p.serving_size?.trim() || `1 serving (${Math.round(sq)} g)`, grams: sq })
  const brands = Array.isArray(p.brands) ? p.brands : (p.brands ?? '').split(',')
  const brand = brands
    .map((b) => b.replace(/^[a-z]{2}:/, '').trim())
    .filter(Boolean)[0]
  return {
    id: `o:${p.code ?? p.product_name}`,
    name: p.product_name.trim(),
    brand: brand ? (brand === brand.toLowerCase() ? capWords(brand) : brand) : undefined,
    source: 'off',
    per100,
    servings,
    gramsKnown: true,
    barcode: p.code,
  }
}

const OFF_FIELDS = 'code,product_name,brands,nutriments,serving_size,serving_quantity'

export async function searchOff(q: string, signal?: AbortSignal, fuzzy = false): Promise<Food[]> {
  const url = new URL('https://search.openfoodfacts.org/search')
  url.searchParams.set('q', fuzzy ? fuzzify(q) : q)
  url.searchParams.set('page_size', '25')
  url.searchParams.set('fields', OFF_FIELDS)
  const r = await fetch(url, { signal })
  if (!r.ok) throw new Error(`OFF ${r.status}`)
  const j = (await r.json()) as { hits: OffProduct[] }
  return (j.hits ?? []).map(fromOff).filter((f): f is Food => !!f)
}

export async function lookupBarcode(code: string): Promise<Food | null> {
  const clean = code.replace(/\D/g, '')
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${clean}.json?fields=${OFF_FIELDS}`)
  if (r.ok) {
    const j = (await r.json()) as { status: number; product?: OffProduct }
    if (j.status === 1 && j.product) {
      const f = fromOff({ ...j.product, code: clean })
      if (f) return f
    }
  }
  try {
    const foods = await searchUsdaBranded(clean)
    const stripped = clean.replace(/^0+/, '')
    return foods.find((f) => f.barcode && f.barcode.replace(/^0+/, '') === stripped) ?? null
  } catch {
    return null
  }
}
