import { useSyncExternalStore } from 'react'
import { get, set } from 'idb-keyval'
import type { AppState } from './types'

export function defaultState(): AppState {
  return {
    version: 1,
    onboarded: false,
    profile: { sex: 'male', birthYear: 1998, heightCm: 178, activity: 1.375, units: 'imperial' },
    goals: {
      mode: 'maintain',
      rateKgPerWeek: 0.5,
      proteinGPerKg: 1.8,
      fatPct: 28,
      adaptive: true,
      weeklyBudget: false,
      bankDays: [5, 6],
      bankPerDay: 150,
      eatBackExercisePct: 50,
      waterMl: 2500,
      stepsGoal: 8000,
      fastingHours: 16,
    },
    diary: [],
    dayFlags: {},
    weights: [],
    measurements: [],
    photos: [],
    water: {},
    exercise: [],
    health: {},
    fasting: { history: [] },
    savedMeals: [],
    customFoods: [],
    recipes: [],
    plan: {},
    grocery: [],
    favorites: [],
    notes: {},
    settings: { theme: 'moonlight', motion: 'full', usdaKey: '', art: { portraitOpacity: 0.35, bgDim: 0.55 } },
  }
}

let state: AppState = defaultState()
let loaded = false
const listeners = new Set<() => void>()
let saveTimer: number | undefined

function emit() {
  listeners.forEach((l) => l())
}

function scheduleSave() {
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(saveNow, 250)
}

export async function saveNow() {
  window.clearTimeout(saveTimer)
  if (loaded) await set('forkcast-state', state)
}

export async function loadState() {
  const saved = await get<AppState>('forkcast-state')
  if (saved) state = migrate(saved)
  loaded = true
  emit()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveNow()
  })
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {})
}

export function migrate(raw: Partial<AppState>): AppState {
  const base = defaultState()
  return {
    ...base,
    ...raw,
    profile: { ...base.profile, ...raw.profile },
    goals: { ...base.goals, ...raw.goals },
    fasting: { ...base.fasting, ...raw.fasting },
    settings: { ...base.settings, ...raw.settings, theme: fixTheme(raw.settings?.theme), art: { ...base.settings.art, ...raw.settings?.art } },
    version: base.version,
  }
}

function fixTheme(t: unknown): AppState['settings']['theme'] {
  if (t === 'moonlight' || t === 'darkhour' || t === 'crimson' || t === 'daylight') return t
  return t === 'light' ? 'daylight' : 'moonlight'
}

export function getState() {
  return state
}

export function setState(update: (s: AppState) => AppState | void) {
  const draft = structuredClone(state)
  const result = update(draft)
  state = result ?? draft
  emit()
  scheduleSave()
}

export function replaceState(next: AppState) {
  state = next
  emit()
  scheduleSave()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useStore<T>(select: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => select(state))
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, () => state)
}

export function uid() {
  return crypto.randomUUID()
}
