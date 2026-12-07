import type { DayFlag, DiaryEntry, Food, Meal, Portion } from './types'
import { setState, uid } from './store'
import { addDays } from './dates'

export function logPortion(date: string, meal: Meal, p: Portion) {
  setState((s) => {
    s.diary.push({ ...p, id: uid(), date, meal, time: Date.now() })
  })
}

export function logPortions(date: string, meal: Meal, list: Portion[]) {
  setState((s) => {
    const now = Date.now()
    list.forEach((p, i) => s.diary.push({ ...p, id: uid(), date, meal, time: now + i }))
  })
}

export function updateEntry(id: string, patch: Partial<DiaryEntry>) {
  setState((s) => {
    const e = s.diary.find((x) => x.id === id)
    if (e) Object.assign(e, patch)
  })
}

export function removeEntry(id: string) {
  setState((s) => {
    s.diary = s.diary.filter((e) => e.id !== id)
  })
}

export function copyDay(from: string, to: string, meal?: Meal) {
  setState((s) => {
    const now = Date.now()
    s.diary
      .filter((e) => e.date === from && (!meal || e.meal === meal))
      .forEach((e, i) => s.diary.push({ ...e, id: uid(), date: to, time: now + i }))
  })
}

export function copyYesterday(date: string, meal?: Meal) {
  copyDay(addDays(date, -1), date, meal)
}

export function addWater(date: string, ml: number) {
  setState((s) => {
    s.water[date] = Math.max(0, (s.water[date] ?? 0) + ml)
  })
}

export function setWeight(date: string, kg: number) {
  setState((s) => {
    s.weights = s.weights.filter((w) => w.date !== date)
    s.weights.push({ date, kg })
  })
}

export function setDayFlag(date: string, flag: DayFlag | null) {
  setState((s) => {
    if (flag) s.dayFlags[date] = flag
    else delete s.dayFlags[date]
  })
}

export function saveCustomFood(food: Food) {
  setState((s) => {
    const i = s.customFoods.findIndex((f) => f.id === food.id)
    if (i >= 0) s.customFoods[i] = food
    else s.customFoods.unshift(food)
  })
}

export function toggleFavorite(foodId: string) {
  setState((s) => {
    s.favorites = s.favorites.includes(foodId) ? s.favorites.filter((f) => f !== foodId) : [foodId, ...s.favorites]
  })
}

export function saveMealFrom(name: string, items: Portion[]) {
  setState((s) => {
    s.savedMeals.unshift({ id: uid(), name, items })
  })
}
