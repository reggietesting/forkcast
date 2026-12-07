import type { Food, NutrientKey, Nutrients } from '../types'
import { allowedTypos, closeWord } from './fuzzy'

type Row = [string, 's' | 'r', ...(number | null)[]]

const ORDER: NutrientKey[] = [
  'kcal',
  'protein',
  'fat',
  'carbs',
  'fiber',
  'sugar',
  'satFat',
  'sodium',
  'cholesterol',
  'potassium',
  'calcium',
  'iron',
  'vitC',
  'vitD',
  'vitA',
  'magnesium',
  'caffeine',
  'alcohol',
]

type Indexed = { row: unknown[]; name: string; words: string[]; survey: boolean }

let index: Indexed[] | null = null
let loading: Promise<Indexed[]> | null = null

export function loadLocal(): Promise<Indexed[]> {
  if (index) return Promise.resolve(index)
  if (!loading) {
    loading = fetch(new URL('data/foods.json', document.baseURI))
      .then((r) => r.json())
      .then((rows: Row[]) => {
        index = rows.map((row) => {
          const name = String(row[0]).toLowerCase()
          return { row, name, words: name.split(/[^a-z0-9%]+/).filter(Boolean), survey: row[1] === 's' }
        })
        return index
      })
  }
  return loading
}

function toFood(row: unknown[]): Food {
  const per100: Nutrients = {}
  ORDER.forEach((k, i) => {
    const v = row[2 + i]
    if (typeof v === 'number') per100[k] = v
  })
  const portions = (row[2 + ORDER.length] as [string, number][]) ?? []
  return {
    id: `l:${row[0]}`,
    name: String(row[0]),
    source: 'local',
    per100,
    servings: portions.map(([label, grams]) => ({ label, grams })),
    gramsKnown: true,
  }
}

export function normalizeQuery(q: string): string[] {
  return q
    .toLowerCase()
    .split(/[^a-z0-9%]+/)
    .filter(Boolean)
    .map((t) => (t.length > 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t))
}

export function scoreName(name: string, words: string[], tokens: string[]): number {
  if (!tokens.every((t) => words.some((w) => w.startsWith(t)))) return -1
  const segs = name.split(',').map((s) => s.split(/[^a-z0-9%]+/).filter(Boolean))
  const first = segs[0] ?? []
  const second = segs[1] ?? []
  const hit = (w: string) => tokens.some((t) => w.startsWith(t))
  let score = 0
  for (const t of tokens) {
    const exact = (w: string) => w === t || w === t + 's' || w === t + 'es'
    if (first.some((w) => w.startsWith(t))) score += 10 + (first.some(exact) ? 3 : 0)
    else if (second.some((w) => w.startsWith(t))) score += 5 + (second.some(exact) ? 2 : 0)
    else score += 1
  }
  const extraFirst = first.filter((w) => !hit(w)).length
  const extraSecond = second.filter((w) => !hit(w)).length
  score -= extraFirst * 5 + extraSecond * 1.5
  if (extraFirst === 0) score += 8
  if (second.some((w) => /^(nfs|raw|brewed|plain|whole|cooked|regular|boiled|baked|grilled|white)$/.test(w))) score += 2
  score -= name.length / 25
  score -= (segs.length - 1) * 0.8
  return score
}

export async function searchLocal(q: string, limit = 40): Promise<Food[]> {
  const tokens = normalizeQuery(q)
  if (!tokens.length) return []
  const idx = await loadLocal()
  const hits: { s: number; row: unknown[] }[] = []
  for (const it of idx) {
    const s = scoreName(it.name, it.words, tokens)
    if (s < 0) continue
    hits.push({ s: s + (it.survey ? 3 : 0) + (/\braw\b/.test(it.name) ? -1 : 0), row: it.row })
  }
  hits.sort((a, b) => b.s - a.s)
  if (hits.length < 5 && tokens.some((t) => allowedTypos(t) > 0)) {
    const seen = new Set(hits.map((h) => h.row))
    const fuzzy: { s: number; row: unknown[] }[] = []
    for (const it of idx) {
      if (seen.has(it.row)) continue
      let misses = 0
      const fixed: string[] = []
      const ok = tokens.every((t) => {
        if (it.words.some((w) => w.startsWith(t))) {
          fixed.push(t)
          return true
        }
        const w = it.words.find((x) => closeWord(t, x))
        if (!w) return false
        misses++
        fixed.push(w)
        return true
      })
      if (!ok || !misses) continue
      fuzzy.push({ s: scoreName(it.name, it.words, fixed) - misses * 3 + (it.survey ? 3 : 0), row: it.row })
    }
    fuzzy.sort((a, b) => b.s - a.s)
    hits.push(...fuzzy.slice(0, limit - hits.length))
  }
  return hits.slice(0, limit).map((h) => toFood(h.row))
}

export async function localFoodByName(name: string): Promise<Food | undefined> {
  const idx = await loadLocal()
  const lower = name.toLowerCase()
  const hit = idx.find((i) => i.name === lower)
  return hit ? toFood(hit.row) : undefined
}
