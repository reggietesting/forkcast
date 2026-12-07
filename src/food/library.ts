import type { AppState, Food, Meal, Nutrients, Portion, Recipe } from '../types'
import { totalOf } from '../nutrients'
import { normalizeQuery, scoreName } from './local'
import { uid } from '../store'

export function recipeToFood(r: Recipe): Food {
  const total = totalOf(r.items)
  const rawGrams = r.items.reduce((a, i) => a + i.grams, 0)
  const cooked = r.cookedGrams && r.cookedGrams > 0 ? r.cookedGrams : rawGrams
  const per100: Nutrients = {}
  const factor = cooked > 0 ? 100 / cooked : 0
  for (const k in total) per100[k as keyof Nutrients] = (total[k as keyof Nutrients] ?? 0) * factor
  const servingGrams = cooked / Math.max(1, r.servings)
  return {
    id: `r:${r.id}`,
    name: r.name,
    source: 'recipe',
    per100,
    servings: [{ label: '1 serving', grams: servingGrams }],
    gramsKnown: true,
  }
}

export function quickFood(name: string, n: Nutrients): Food {
  return {
    id: `q:${uid()}`,
    name: name || 'Quick add',
    source: 'quick',
    per100: n,
    servings: [{ label: '1 entry', grams: 100 }],
    gramsKnown: false,
  }
}

export function quickPortion(name: string, n: Nutrients): Portion {
  return { food: quickFood(name, n), grams: 100, servingLabel: '1 entry', qty: 1 }
}

export function myFoods(s: AppState): Food[] {
  return [...s.customFoods, ...s.recipes.map(recipeToFood)]
}

export type UsageStat = { food: Food; count: number; last: number; lastPortion: Portion; meals: Record<Meal, number>; hours: number[] }

export function usageStats(s: AppState): UsageStat[] {
  const map = new Map<string, UsageStat>()
  for (const e of s.diary) {
    if (e.food.source === 'quick') continue
    const cur = map.get(e.food.id)
    if (!cur) {
      map.set(e.food.id, {
        food: e.food,
        count: 1,
        last: e.time,
        lastPortion: { food: e.food, grams: e.grams, servingLabel: e.servingLabel, qty: e.qty },
        meals: { breakfast: 0, lunch: 0, dinner: 0, snacks: 0, [e.meal]: 1 },
        hours: [new Date(e.time).getHours()],
      })
    } else {
      cur.count++
      cur.meals[e.meal]++
      cur.hours.push(new Date(e.time).getHours())
      if (e.time > cur.last) {
        cur.last = e.time
        cur.food = e.food
        cur.lastPortion = { food: e.food, grams: e.grams, servingLabel: e.servingLabel, qty: e.qty }
      }
    }
  }
  return [...map.values()]
}

export function recentFoods(s: AppState, limit = 30): UsageStat[] {
  return usageStats(s)
    .sort((a, b) => b.last - a.last)
    .slice(0, limit)
}

export function frequentFoods(s: AppState, limit = 30): UsageStat[] {
  return usageStats(s)
    .sort((a, b) => b.count - a.count || b.last - a.last)
    .slice(0, limit)
}

export function suggestedFor(s: AppState, meal: Meal, limit = 8): UsageStat[] {
  const hour = new Date().getHours()
  return usageStats(s)
    .map((u) => {
      const near = u.hours.filter((h) => Math.abs(h - hour) <= 2).length
      return { u, score: u.meals[meal] * 3 + near * 2 + u.count * 0.5 }
    })
    .filter((x) => x.u.meals[meal] > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.u)
}

export function searchMine(s: AppState, q: string): Food[] {
  const tokens = normalizeQuery(q)
  if (!tokens.length) return []
  const pool = new Map<string, Food>()
  for (const f of myFoods(s)) pool.set(f.id, f)
  for (const u of usageStats(s)) if (!pool.has(u.food.id)) pool.set(u.food.id, u.food)
  return [...pool.values()]
    .map((f) => {
      const name = `${f.name} ${f.brand ?? ''}`.toLowerCase()
      return { f, s: scoreName(name, name.split(/[^a-z0-9%]+/).filter(Boolean), tokens) }
    })
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 15)
    .map((x) => x.f)
}

export function newCustomFood(): Food {
  return { id: `c:${uid()}`, name: '', source: 'custom', per100: {}, servings: [], gramsKnown: true }
}
