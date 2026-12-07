import type { AppState, Nutrients, WeightEntry } from './types'
import { addDays, daysBetween, range, today, weekStart, weekday } from './dates'
import { sumNutrients, portionNutrients } from './nutrients'

export const KG_PER_LB = 0.45359237
export const CM_PER_IN = 2.54

export function kgToDisplay(kg: number, units: 'metric' | 'imperial'): number {
  return units === 'imperial' ? kg / KG_PER_LB : kg
}

export function displayToKg(v: number, units: 'metric' | 'imperial'): number {
  return units === 'imperial' ? v * KG_PER_LB : v
}

export function weightUnit(units: 'metric' | 'imperial'): string {
  return units === 'imperial' ? 'lb' : 'kg'
}

export function cmToDisplay(cm: number, units: 'metric' | 'imperial'): number {
  return units === 'imperial' ? cm / CM_PER_IN : cm
}

export function displayToCm(v: number, units: 'metric' | 'imperial'): number {
  return units === 'imperial' ? v * CM_PER_IN : v
}

export function lengthUnit(units: 'metric' | 'imperial'): string {
  return units === 'imperial' ? 'in' : 'cm'
}

export function age(s: AppState): number {
  return new Date().getFullYear() - s.profile.birthYear
}

export function sortedWeights(s: AppState): WeightEntry[] {
  return [...s.weights].sort((a, b) => (a.date < b.date ? -1 : 1))
}

export function latestWeight(s: AppState): number {
  const w = sortedWeights(s)
  return w.length ? w[w.length - 1].kg : s.profile.sex === 'male' ? 80 : 65
}

export function bmr(s: AppState, kg = latestWeight(s)): number {
  const p = s.profile
  return 10 * kg + 6.25 * p.heightCm - 5 * age(s) + (p.sex === 'male' ? 5 : -161)
}

export function staticTdee(s: AppState, kg = latestWeight(s)): number {
  return bmr(s, kg) * s.profile.activity
}

export type TrendPoint = { date: string; kg?: number; trend: number }

export function trendSeries(s: AppState): TrendPoint[] {
  const cached = trendCache.get(s.weights)
  if (cached) return cached
  const result = computeTrend(s)
  trendCache.set(s.weights, result)
  return result
}

function computeTrend(s: AppState): TrendPoint[] {
  const w = sortedWeights(s)
  if (!w.length) return []
  const byDate = new Map(w.map((e) => [e.date, e.kg]))
  const out: TrendPoint[] = []
  let trend = w[0].kg
  let idx = 0
  for (const d of range(w[0].date, w[w.length - 1].date)) {
    while (idx + 1 < w.length && w[idx + 1].date <= d) idx++
    const kg = byDate.get(d)
    let value = w[idx].kg
    if (kg == null && idx + 1 < w.length) {
      const prev = w[idx]
      const next = w[idx + 1]
      value = prev.kg + ((next.kg - prev.kg) * daysBetween(prev.date, d)) / daysBetween(prev.date, next.date)
    }
    trend = trend + 0.1 * (value - trend)
    out.push({ date: d, kg, trend })
  }
  return out
}

export function trendAt(series: TrendPoint[], date: string): number | undefined {
  if (!series.length) return undefined
  if (date < series[0].date) return undefined
  if (date >= series[series.length - 1].date) return series[series.length - 1].trend
  return series.find((p) => p.date === date)?.trend
}

type DiaryIndex = { entries: Map<string, AppState['diary']>; intake: Map<string, Nutrients> }

const diaryIndexCache = new WeakMap<AppState['diary'], DiaryIndex>()

function diaryIndex(s: AppState): DiaryIndex {
  let idx = diaryIndexCache.get(s.diary)
  if (!idx) {
    const entries = new Map<string, AppState['diary']>()
    for (const e of s.diary) {
      const list = entries.get(e.date)
      if (list) list.push(e)
      else entries.set(e.date, [e])
    }
    idx = { entries, intake: new Map() }
    diaryIndexCache.set(s.diary, idx)
  }
  return idx
}

export function dayEntries(s: AppState, date: string) {
  return diaryIndex(s).entries.get(date) ?? []
}

export function dayIntake(s: AppState, date: string): Nutrients {
  const idx = diaryIndex(s)
  let n = idx.intake.get(date)
  if (!n) {
    n = sumNutrients((idx.entries.get(date) ?? []).map(portionNutrients))
    idx.intake.set(date, n)
  }
  return { ...n }
}

export function isCompleteDay(s: AppState, date: string): boolean {
  return (dayIntake(s, date).kcal ?? 0) >= 800
}

export type AdaptiveResult = {
  tdee: number
  observed: number
  confidence: number
  completeDays: number
  windowDays: number
  avgIntake: number
  trendChangeKg: number
}

const adaptiveCache = new WeakMap<AppState, Map<string, AdaptiveResult | null>>()
const trendCache = new WeakMap<AppState['weights'], TrendPoint[]>()

export function adaptiveTdee(s: AppState, asOf = today()): AdaptiveResult | null {
  let byDate = adaptiveCache.get(s)
  if (!byDate) {
    byDate = new Map()
    adaptiveCache.set(s, byDate)
  }
  if (byDate.has(asOf)) return byDate.get(asOf)!
  const result = computeAdaptive(s, asOf)
  byDate.set(asOf, result)
  return result
}

function computeAdaptive(s: AppState, asOf: string): AdaptiveResult | null {
  const end = addDays(asOf, -1)
  const start = addDays(end, -27)
  const series = trendSeries(s)
  if (series.length < 10) return null
  const days = range(start, end)
  const complete = days.filter((d) => isCompleteDay(s, d))
  if (complete.length < 10) return null
  const firstDay = complete[0]
  const lastDay = complete[complete.length - 1]
  const t0 = trendAt(series, firstDay)
  const t1 = trendAt(series, lastDay)
  if (t0 == null || t1 == null) return null
  const span = Math.max(1, daysBetween(firstDay, lastDay))
  const avgIntake = complete.reduce((a, d) => a + (dayIntake(s, d).kcal ?? 0), 0) / complete.length
  const change = t1 - t0
  const stat = staticTdee(s)
  const observedRaw = avgIntake - (change * 7700) / span
  const observed = Math.min(stat * 1.3, Math.max(stat * 0.7, observedRaw))
  const confidence = Math.min(1, complete.length / 21)
  return {
    tdee: stat * (1 - confidence) + observed * confidence,
    observed,
    confidence,
    completeDays: complete.length,
    windowDays: days.length,
    avgIntake,
    trendChangeKg: change,
  }
}

export function maintenance(s: AppState, date = today()): number {
  if (s.goals.adaptive) {
    const a = adaptiveTdee(s, date)
    if (a) return a.tdee
  }
  return staticTdee(s)
}

export function exerciseFor(s: AppState, date: string): number {
  return s.exercise.filter((e) => e.date === date).reduce((a, e) => a + e.kcal, 0)
}

export type DayTarget = {
  kcal: number
  protein: number
  carbs: number
  fat: number
  maintenance: number
  notes: string[]
}

export function goalDelta(s: AppState): number {
  const r = (s.goals.rateKgPerWeek * 7700) / 7
  return s.goals.mode === 'cut' ? -r : s.goals.mode === 'bulk' ? r : 0
}

export function targetFor(s: AppState, date = today()): DayTarget {
  const g = s.goals
  const maint = maintenance(s, date)
  const notes: string[] = []
  let kcal = g.calorieOverride ?? maint + goalDelta(s)
  const flag = s.dayFlags[date]
  if (flag && g.mode === 'cut') {
    kcal = g.calorieOverride ? g.calorieOverride - goalDelta(s) : maint
    notes.push(flag === 'refeed' ? 'Refeed day: eating at maintenance' : 'Diet break: eating at maintenance')
  }
  if (g.weeklyBudget && !flag && g.bankDays.length > 0 && g.bankDays.length < 7) {
    const banks = g.bankDays.length
    if (g.bankDays.includes(weekday(date))) {
      const extra = (g.bankPerDay * (7 - banks)) / banks
      kcal += extra
      notes.push(`Weekly budget: +${Math.round(extra)} banked`)
    } else {
      kcal -= g.bankPerDay
      notes.push(`Weekly budget: −${g.bankPerDay} saved for later`)
    }
  }
  const floor = s.profile.sex === 'male' ? 1500 : 1200
  if (kcal < floor) {
    kcal = floor
    notes.push(`Held at a safe minimum of ${floor}`)
  }
  const ex = exerciseFor(s, date)
  if (ex > 0 && g.eatBackExercisePct > 0) {
    const back = (ex * g.eatBackExercisePct) / 100
    kcal += back
    notes.push(`+${Math.round(back)} from exercise`)
  }
  kcal = Math.round(kcal)
  const kg = latestWeight(s)
  const protein = g.proteinOverride ?? Math.round(g.proteinGPerKg * kg)
  const fat = g.fatOverride ?? Math.round((kcal * g.fatPct) / 100 / 9)
  const carbs = g.carbsOverride ?? Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))
  if (flag === 'refeed' && g.carbsOverride == null) notes.push('Refeed: extra calories go to carbs')
  return { kcal, protein, carbs, fat, maintenance: Math.round(maint), notes }
}

export type WeekSummary = {
  start: string
  days: { date: string; kcal: number; target: number; logged: boolean }[]
  budget: number
  consumed: number
  remaining: number
}

export function weekSummary(s: AppState, date = today()): WeekSummary {
  const start = weekStart(date)
  const days = range(start, addDays(start, 6)).map((d) => {
    const kcal = dayIntake(s, d).kcal ?? 0
    return { date: d, kcal, target: targetFor(s, d).kcal, logged: dayEntries(s, d).length > 0 }
  })
  const budget = days.reduce((a, d) => a + d.target, 0)
  const consumed = days.reduce((a, d) => a + d.kcal, 0)
  return { start, days, budget, consumed, remaining: budget - consumed }
}

export function trendRateKgPerWeek(s: AppState, days = 28): number | null {
  const series = trendSeries(s)
  if (series.length < 7) return null
  const pts = series.slice(-days)
  const n = pts.length
  const xs = pts.map((_, i) => i)
  const ys = pts.map((p) => p.trend)
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my)
    den += (xs[i] - mx) ** 2
  }
  return den ? (num / den) * 7 : null
}

export type Projection = { etaDate: string; weeks: number; basis: 'trend' | 'plan' } | null

export function projection(s: AppState): Projection {
  const target = s.goals.targetWeightKg
  if (target == null) return null
  const series = trendSeries(s)
  const current = series.length ? series[series.length - 1].trend : latestWeight(s)
  const diff = target - current
  if (Math.abs(diff) < 0.2) return { etaDate: today(), weeks: 0, basis: 'trend' }
  const trendRate = trendRateKgPerWeek(s)
  let rate = trendRate
  let basis: 'trend' | 'plan' = 'trend'
  if (rate == null || Math.sign(rate) !== Math.sign(diff) || Math.abs(rate) < 0.05) {
    rate = Math.sign(diff) * s.goals.rateKgPerWeek
    basis = 'plan'
  }
  if (!rate) return null
  const weeks = diff / rate
  if (weeks <= 0 || weeks > 260) return null
  return { etaDate: addDays(today(), Math.round(weeks * 7)), weeks, basis }
}

export function loggingStreak(s: AppState): number {
  const dates = new Set(s.diary.map((e) => e.date))
  let d = today()
  if (!dates.has(d)) d = addDays(d, -1)
  let n = 0
  while (dates.has(d)) {
    n++
    d = addDays(d, -1)
  }
  return n
}
