export type WeightUnit = 'lb' | 'kg' | 'st'

export type HealthParse = {
  date: string
  dateFound: boolean
  steps?: number
  activeKcal?: number
  workoutMinutes?: number
  weight?: number
  weightUnit?: WeightUnit
  weightKg?: number
  unitGuessed: boolean
  found: string[]
}

type Field = 'steps' | 'active' | 'weight' | 'unit' | 'minutes' | 'date'

const KEY_ALIASES: Record<string, Field> = {
  steps: 'steps',
  step: 'steps',
  stepcount: 'steps',
  step_count: 'steps',
  active: 'active',
  activekcal: 'active',
  active_kcal: 'active',
  activeenergy: 'active',
  active_energy: 'active',
  energy: 'active',
  kcal: 'active',
  calories: 'active',
  cal: 'active',
  weight: 'weight',
  bodymass: 'weight',
  body_mass: 'weight',
  mass: 'weight',
  unit: 'unit',
  units: 'unit',
  weightunit: 'unit',
  weight_unit: 'unit',
  minutes: 'minutes',
  mins: 'minutes',
  min: 'minutes',
  workout: 'minutes',
  workouts: 'minutes',
  workoutminutes: 'minutes',
  workout_minutes: 'minutes',
  exercise: 'minutes',
  exerciseminutes: 'minutes',
  exercise_minutes: 'minutes',
  duration: 'minutes',
  date: 'date',
  day: 'date',
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function localKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function candidates(token: string): number[] {
  const t = token.replace(/[   ']/g, '')
  const comma = t.includes(',')
  const dot = t.includes('.')
  if (comma && dot) {
    const decimalIsComma = t.lastIndexOf(',') > t.lastIndexOf('.')
    const clean = decimalIsComma ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
    return [parseFloat(clean)]
  }
  if (comma) {
    const parts = t.split(',')
    if (parts.length > 2) return [parseFloat(parts.join(''))]
    if (/^\d{1,3},\d{3}$/.test(t)) return [parseFloat(parts.join('')), parseFloat(parts.join('.'))]
    return [parseFloat(parts.join('.'))]
  }
  if (dot) {
    const parts = t.split('.')
    if (parts.length > 2) return [parseFloat(parts.join(''))]
    if (/^\d{1,3}\.\d{3}$/.test(t)) return [parseFloat(t), parseFloat(parts.join(''))]
    return [parseFloat(t)]
  }
  return [parseFloat(t)]
}

function pick(values: number[], ok: (n: number) => boolean): number | undefined {
  const good = values.filter((n) => Number.isFinite(n) && ok(n))
  return good[0]
}

function firstNumber(value: string): { values: number[]; rest: string } | null {
  const m = /\d{1,3}(?:[ \u00a0\u202f']\d{3}(?!\d))+(?:[.,]\d+)?|\d+(?:[.,]\d+)*/.exec(value)
  if (!m) return null
  return { values: candidates(m[0]), rest: value.slice(m.index + m[0].length) }
}

function unitWord(rest: string): string {
  const m = /^\s*([a-zµ]+)/i.exec(rest)
  return m ? m[1].toLowerCase() : ''
}

function weightUnitOf(word: string): WeightUnit | undefined {
  if (/^(lb|lbs|pound|pounds)$/.test(word)) return 'lb'
  if (/^(kg|kgs|kilo|kilos|kilogram|kilograms)$/.test(word)) return 'kg'
  if (/^(st|stone|stones)$/.test(word)) return 'st'
  return undefined
}

function toKg(v: number, unit: WeightUnit): number {
  if (unit === 'lb') return v * 0.45359237
  if (unit === 'st') return v * 6.35029318
  return v
}

function parseSteps(value: string): number | undefined {
  const n = firstNumber(value)
  if (!n) return undefined
  const v = pick(n.values, (x) => Number.isInteger(x) && x <= 300000) ?? pick(n.values, (x) => x <= 300000)
  return v == null ? undefined : Math.round(v)
}

function parseEnergy(value: string): number | undefined {
  const n = firstNumber(value)
  if (!n) return undefined
  const word = unitWord(n.rest)
  const factor = /^(kj|kilojoules?)$/.test(word) ? 1 / 4.184 : 1
  const v = pick(n.values, (x) => x * factor <= 20000)
  return v == null ? undefined : Math.round(v * factor)
}

function parseMinutes(value: string): number | undefined {
  const clock = /(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(value)
  if (clock) {
    const a = Number(clock[1])
    const b = Number(clock[2])
    const c = clock[3] != null ? Number(clock[3]) : undefined
    const mins = c != null ? a * 60 + b + c / 60 : a * 60 + b
    return mins <= 1440 ? Math.round(mins) : undefined
  }
  const n = firstNumber(value)
  if (!n) return undefined
  const word = unitWord(n.rest)
  let factor = 1
  if (/^(h|hr|hrs|hour|hours)$/.test(word)) factor = 60
  else if (/^(s|sec|secs|second|seconds)$/.test(word)) factor = 1 / 60
  const v = pick(n.values, (x) => x * factor <= 1440)
  return v == null ? undefined : Math.round(v * factor)
}

function parseWeight(value: string): { weight: number; unit?: WeightUnit } | undefined {
  const n = firstNumber(value)
  if (!n) return undefined
  const unit = weightUnitOf(unitWord(n.rest))
  const ok = (x: number) => {
    const kg = toKg(x, unit ?? 'kg')
    return unit ? kg >= 20 && kg <= 400 : x >= 20 && x <= 900
  }
  const v = pick(n.values, ok)
  if (v == null) return undefined
  return { weight: Math.round(v * 10) / 10, unit }
}

function validDate(y: number, m: number, d: number): string | undefined {
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return undefined
  const dt = new Date(y, m - 1, d)
  if (dt.getMonth() !== m - 1) return undefined
  return localKey(dt)
}

function parseDate(value: string, todayKey: string): string | undefined {
  const v = value.trim().toLowerCase()
  if (/^today\b/.test(v)) return todayKey
  if (/^yesterday\b/.test(v)) {
    const [y, m, d] = todayKey.split('-').map(Number)
    return localKey(new Date(y, m - 1, d - 1))
  }
  const iso = /(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(v)
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  const dm = /(\d{1,2})\.?\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})/.exec(v)
  if (dm && MONTHS.includes(dm[2])) return validDate(Number(dm[3]), MONTHS.indexOf(dm[2]) + 1, Number(dm[1]))
  const md = /([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(v)
  if (md && MONTHS.includes(md[1])) return validDate(Number(md[3]), MONTHS.indexOf(md[1]) + 1, Number(md[2]))
  return undefined
}

export function parseHealthText(text: string, opts: { today?: string; fallbackUnit?: 'lb' | 'kg' } = {}): HealthParse {
  const todayKey = opts.today ?? localKey(new Date())
  const src = (text ?? '').replace(/\r/g, '\n')
  const out: HealthParse = { date: todayKey, dateFound: false, unitGuessed: false, found: [] }
  const keyRe = /([A-Za-z][A-Za-z_]*)\s*[=:]/g
  const keys: { field: Field; start: number; valueStart: number }[] = []
  let m: RegExpExecArray | null
  while ((m = keyRe.exec(src))) {
    const field = KEY_ALIASES[m[1].toLowerCase()]
    if (field) keys.push({ field, start: m.index, valueStart: m.index + m[0].length })
  }
  let unitKey: WeightUnit | undefined
  let rawWeight: { weight: number; unit?: WeightUnit } | undefined
  let remaining = src
  keys.forEach((k, i) => {
    const end = i + 1 < keys.length ? keys[i + 1].start : src.length
    const value = src.slice(k.valueStart, end).split('\n')[0]
    remaining = remaining.slice(0, k.start) + ' '.repeat(end - k.start) + remaining.slice(end)
    if (k.field === 'steps' && out.steps == null) out.steps = parseSteps(value)
    else if (k.field === 'active' && out.activeKcal == null) out.activeKcal = parseEnergy(value)
    else if (k.field === 'minutes' && out.workoutMinutes == null) out.workoutMinutes = parseMinutes(value)
    else if (k.field === 'weight' && !rawWeight) rawWeight = parseWeight(value)
    else if (k.field === 'unit' && !unitKey) unitKey = weightUnitOf(unitWord(value))
    else if (k.field === 'date' && !out.dateFound) {
      const d = parseDate(value, todayKey)
      if (d) {
        out.date = d
        out.dateFound = true
      }
    }
  })
  if (!out.dateFound) {
    const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(src)
    const d = iso ? validDate(Number(iso[1]), Number(iso[2]), Number(iso[3])) : undefined
    if (d) {
      out.date = d
      out.dateFound = true
    }
  }
  remaining = remaining.replace(/\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/g, ' ')
  const tagged = /(\d{1,3}(?:[   ']\d{3}(?!\d))+(?:[.,]\d+)?|\d+(?:[.,]\d+)*)\s*(steps?|kcal|kilocalories|calories|cal|kj|lbs?|pounds?|kgs?|kilograms?|st|stone|mins?|minutes?)\b/gi
  let t: RegExpExecArray | null
  while ((t = tagged.exec(remaining))) {
    const word = t[2].toLowerCase()
    const chunk = `${t[1]} ${word}`
    if (/^steps?$/.test(word)) {
      if (out.steps == null) out.steps = parseSteps(chunk)
    } else if (/^(kcal|kilocalories|calories|cal|kj)$/.test(word)) {
      if (out.activeKcal == null) out.activeKcal = parseEnergy(chunk)
    } else if (/^(mins?|minutes?)$/.test(word)) {
      if (out.workoutMinutes == null) out.workoutMinutes = parseMinutes(chunk)
    } else if (!rawWeight) {
      const w = parseWeight(chunk)
      if (w?.unit) rawWeight = w
    }
  }
  if (rawWeight) {
    let unit = rawWeight.unit ?? unitKey
    if (!unit) {
      unit = opts.fallbackUnit ?? (rawWeight.weight > 200 ? 'lb' : 'kg')
      out.unitGuessed = true
    }
    const kg = toKg(rawWeight.weight, unit)
    if (kg >= 20 && kg <= 400) {
      out.weight = rawWeight.weight
      out.weightUnit = unit
      out.weightKg = Math.round(kg * 100) / 100
    }
  }
  if (out.steps != null) out.found.push('steps')
  if (out.activeKcal != null) out.found.push('active')
  if (out.workoutMinutes != null) out.found.push('minutes')
  if (out.weight != null) out.found.push('weight')
  if (out.dateFound) out.found.push('date')
  return out
}
