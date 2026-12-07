import type { AppState, NutrientKey, Nutrients } from '../../types'
import { portionNutrients } from '../../nutrients'
import { adaptiveTdee, bmr, targetFor, trendAt, trendSeries, type DayTarget, type TrendPoint } from '../../calc'
import { addDays, range, today, weekStart } from '../../dates'

export type InsightData = {
  s: AppState
  today: string
  intake: Map<string, Nutrients>
  target: (date: string) => DayTarget
  series: TrendPoint[]
}

export function buildData(s: AppState): InsightData {
  const intake = new Map<string, Nutrients>()
  for (const e of s.diary) {
    const n = portionNutrients(e)
    let acc = intake.get(e.date)
    if (!acc) {
      acc = {}
      intake.set(e.date, acc)
    }
    for (const k in n) {
      const key = k as NutrientKey
      acc[key] = (acc[key] ?? 0) + (n[key] ?? 0)
    }
  }
  const t = today()
  return { s, today: t, intake, target: makeTargets(s, t), series: trendSeries(s) }
}

function makeTargets(s: AppState, t: string): (date: string) => DayTarget {
  const cache = new Map<string, DayTarget>()
  const weekly = new Map<string, AppState>()
  const exactFrom = addDays(t, -31)
  const proxy = (date: string): AppState => {
    const ws = weekStart(date)
    let st = weekly.get(ws)
    if (!st) {
      const a = adaptiveTdee(s, ws)
      const base = bmr(s)
      st =
        a && base > 0
          ? { ...s, goals: { ...s.goals, adaptive: false }, profile: { ...s.profile, activity: a.tdee / base } }
          : { ...s, goals: { ...s.goals, adaptive: false } }
      weekly.set(ws, st)
    }
    return st
  }
  return (date: string) => {
    let hit = cache.get(date)
    if (!hit) {
      hit = !s.goals.adaptive || date >= exactFrom ? targetFor(s, date) : targetFor(proxy(date), date)
      cache.set(date, hit)
    }
    return hit
  }
}

export function kcalOf(d: InsightData, date: string): number {
  return d.intake.get(date)?.kcal ?? 0
}

export function recentLogged(d: InsightData, n = 7): { dates: string[]; withToday: boolean } {
  const past = range(addDays(d.today, -n), addDays(d.today, -1)).filter((x) => d.intake.has(x))
  if (past.length) return { dates: past, withToday: false }
  return { dates: d.intake.has(d.today) ? [d.today] : [], withToday: true }
}

export type PeriodStats = {
  days: number
  logged: number
  avgKcal: number | null
  avgProtein: number | null
  onTarget: number
  proteinHit: number
  trendChange: number | null
  score: number | null
  grade: string
}

export function gradeFor(score: number | null): string {
  if (score == null) return '–'
  if (score >= 90) return 'A'
  if (score >= 80) return 'B'
  if (score >= 70) return 'C'
  if (score >= 60) return 'D'
  return 'F'
}

export function periodStats(d: InsightData, dates: string[]): PeriodStats {
  let logged = 0
  let kcal = 0
  let protein = 0
  let onTarget = 0
  let proteinHit = 0
  for (const date of dates) {
    const n = d.intake.get(date)
    if (!n) continue
    logged++
    const k = n.kcal ?? 0
    const p = n.protein ?? 0
    kcal += k
    protein += p
    const tg = d.target(date)
    if (tg.kcal > 0 && Math.abs(k / tg.kcal - 1) <= 0.1) onTarget++
    if (tg.protein > 0 && p >= tg.protein * 0.9) proteinHit++
  }
  let trendChange: number | null = null
  if (dates.length) {
    const end = trendAt(d.series, dates[dates.length - 1])
    const start = trendAt(d.series, addDays(dates[0], -1))
    if (end != null && start != null) trendChange = end - start
  }
  const score =
    dates.length && logged ? Math.round(100 * (0.4 * (logged / dates.length) + 0.4 * (onTarget / logged) + 0.2 * (proteinHit / logged))) : null
  return {
    days: dates.length,
    logged,
    avgKcal: logged ? kcal / logged : null,
    avgProtein: logged ? protein / logged : null,
    onTarget,
    proteinHit,
    trendChange,
    score,
    grade: gradeFor(score),
  }
}

export function streaks(d: InsightData): { longest: number; total: number } {
  const dates = [...d.intake.keys()].sort()
  let longest = 0
  let run = 0
  let prev = ''
  for (const date of dates) {
    run = prev && addDays(prev, 1) === date ? run + 1 : 1
    if (run > longest) longest = run
    prev = date
  }
  return { longest, total: dates.length }
}
