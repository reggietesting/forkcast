import type { Food, Nutrients, Portion } from '../../types'
import { normalizeQuery, scoreName } from '../../food/local'

export type MenuNutrients = Partial<Record<'kcal' | 'fat' | 'satFat' | 'carbs' | 'fiber' | 'sugar' | 'protein' | 'sodium' | 'cholesterol' | 'caffeine', number>>

export type MenuSize = { label: string; grams?: number; ml?: number; n: MenuNutrients }

export type MenuMod = { label: string; n: MenuNutrients }

export type MenuRole = 'main' | 'side' | 'drink' | 'dessert' | 'breakfast' | 'extra'

export type MenuItem = { id: string; name: string; category: string; role: MenuRole; sizes: MenuSize[]; mods?: MenuMod[] }

export type ChainMenu = {
  id: string
  name: string
  colors: [string, string]
  sources: { url: string; official: boolean; fetched?: string; sourceDate?: string }[]
  categories: string[]
  items: MenuItem[]
}

export type ChainInfo = { id: string; name: string; colors: [string, string]; kind: string }

export const CHAINS: ChainInfo[] = [
  { id: 'mcdonalds', name: "McDonald's", colors: ['#DA291C', '#FFC72C'], kind: 'Burgers' },
  { id: 'chick-fil-a', name: 'Chick-fil-A', colors: ['#DD0033', '#FFFFFF'], kind: 'Chicken' },
  { id: 'taco-bell', name: 'Taco Bell', colors: ['#702082', '#F7A800'], kind: 'Mexican' },
  { id: 'wendys', name: "Wendy's", colors: ['#E2203D', '#FFFFFF'], kind: 'Burgers' },
  { id: 'burger-king', name: 'Burger King', colors: ['#D62300', '#F5EBDC'], kind: 'Burgers' },
  { id: 'chipotle', name: 'Chipotle', colors: ['#441500', '#A81612'], kind: 'Mexican' },
  { id: 'subway', name: 'Subway', colors: ['#008C15', '#FFC600'], kind: 'Subs' },
  { id: 'starbucks', name: 'Starbucks', colors: ['#00704A', '#FFFFFF'], kind: 'Coffee' },
  { id: 'popeyes', name: 'Popeyes', colors: ['#F15A22', '#FFFFFF'], kind: 'Chicken' },
  { id: 'sonic', name: 'Sonic', colors: ['#0D6EB5', '#FFD200'], kind: 'Drive-in' },
  { id: 'dunkin', name: "Dunkin'", colors: ['#FF671F', '#DA1884'], kind: 'Coffee' },
  { id: 'dominos', name: "Domino's", colors: ['#006491', '#E31837'], kind: 'Pizza' },
  { id: 'pizza-hut', name: 'Pizza Hut', colors: ['#EE3A43', '#000000'], kind: 'Pizza' },
  { id: 'kfc', name: 'KFC', colors: ['#A3080C', '#FFFFFF'], kind: 'Chicken' },
  { id: 'panda-express', name: 'Panda Express', colors: ['#D02030', '#FFFFFF'], kind: 'Chinese' },
  { id: 'five-guys', name: 'Five Guys', colors: ['#D21033', '#FFFFFF'], kind: 'Burgers' },
  { id: 'jack-in-the-box', name: 'Jack in the Box', colors: ['#E31837', '#FFFFFF'], kind: 'Burgers' },
  { id: 'arbys', name: "Arby's", colors: ['#D71920', '#FFFFFF'], kind: 'Sandwiches' },
  { id: 'whataburger', name: 'Whataburger', colors: ['#F26522', '#FFFFFF'], kind: 'Burgers' },
  { id: 'raising-canes', name: "Raising Cane's", colors: ['#E31837', '#FFD200'], kind: 'Chicken' },
  { id: 'in-n-out', name: 'In-N-Out', colors: ['#E21E26', '#FFE600'], kind: 'Burgers' },
  { id: 'shake-shack', name: 'Shake Shack', colors: ['#1F1F1F', '#7CB342'], kind: 'Burgers' },
  { id: 'panera', name: 'Panera Bread', colors: ['#4A6A2F', '#F2E8D5'], kind: 'Bakery-cafe' },
  { id: 'dairy-queen', name: 'Dairy Queen', colors: ['#EE3124', '#007DC5'], kind: 'Treats' },
  { id: 'wingstop', name: 'Wingstop', colors: ['#006938', '#FFFFFF'], kind: 'Wings' },
]

export const CHAIN_BY_ID = Object.fromEntries(CHAINS.map((c) => [c.id, c])) as Record<string, ChainInfo>

const cache = new Map<string, Promise<ChainMenu | null>>()

export function loadChain(id: string): Promise<ChainMenu | null> {
  let p = cache.get(id)
  if (!p) {
    p = fetch(new URL(`data/restaurants/${id}.json`, document.baseURI))
      .then((r) => (r.ok ? (r.json() as Promise<ChainMenu>) : null))
      .catch(() => null)
    p.then((m) => {
      if (!m) cache.delete(id)
    })
    cache.set(id, p)
  }
  return p
}

export function addNutrients(base: MenuNutrients, mods: MenuMod[]): Nutrients {
  const out: Nutrients = { ...base }
  for (const m of mods) {
    for (const k in m.n) {
      const key = k as keyof MenuNutrients
      out[key] = Math.max(0, (out[key] ?? 0) + (m.n[key] ?? 0))
    }
  }
  return out
}

export function menuFood(chain: Pick<ChainMenu, 'id' | 'name'>, item: MenuItem, size: MenuSize, mods: MenuMod[] = []): Food {
  const n = addNutrients(size.n, mods)
  const weight = size.grams ?? size.ml
  const grams = weight && weight > 0 ? weight : 100
  const per100: Nutrients = {}
  for (const k in n) {
    const key = k as keyof Nutrients
    per100[key] = ((n[key] ?? 0) * 100) / grams
  }
  const modKey = mods
    .map((m) => m.label)
    .sort()
    .join('+')
  const label = item.sizes.length > 1 ? size.label : '1 item'
  const modText = mods.length ? ` · ${mods.map((m) => m.label).join(', ')}` : ''
  return {
    id: `m:${chain.id}:${item.id}:${size.label}${modKey ? ':' + modKey : ''}`,
    name: `${item.name}${item.sizes.length > 1 ? ` (${size.label})` : ''}${modText}`,
    brand: chain.name,
    source: 'restaurant',
    per100,
    servings: [{ label, grams }],
    gramsKnown: !!(weight && weight > 0),
  }
}

export function menuPortion(chain: Pick<ChainMenu, 'id' | 'name'>, item: MenuItem, size: MenuSize, mods: MenuMod[] = [], qty = 1): Portion {
  const food = menuFood(chain, item, size, mods)
  const s = food.servings[0]
  return { food, grams: s.grams * qty, servingLabel: s.label, qty }
}

export function itemKcal(item: MenuItem, size = item.sizes[0]): number {
  return size?.n.kcal ?? 0
}

export type MenuHit = { chain: ChainMenu; item: MenuItem; score: number }

let allLoading: Promise<ChainMenu[]> | null = null

export function loadAllChains(): Promise<ChainMenu[]> {
  if (!allLoading) {
    allLoading = Promise.all(CHAINS.map((c) => loadChain(c.id))).then((list) => list.filter((m): m is ChainMenu => !!m))
  }
  return allLoading
}

export async function searchMenus(q: string, limit = 12): Promise<MenuHit[]> {
  const tokens = normalizeQuery(q)
  if (!tokens.length) return []
  const chains = await loadAllChains()
  const hits: MenuHit[] = []
  for (const chain of chains) {
    const chainWords = chain.name.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean)
    for (const item of chain.items) {
      const name = `${item.name} ${chain.name}`.toLowerCase().replace(/['’]/g, '')
      const words = name.split(/[^a-z0-9%]+/).filter(Boolean)
      const score = scoreName(item.name.toLowerCase().replace(/['’]/g, ''), words, tokens)
      if (score < 0) continue
      const chainBonus = tokens.some((t) => chainWords.some((w) => w.startsWith(t))) ? 6 : 0
      hits.push({ chain, item, score: score + chainBonus })
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit)
}
