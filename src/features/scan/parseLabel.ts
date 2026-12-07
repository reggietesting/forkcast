import type { NutrientKey } from '../../types'

export type ParsedLabel = {
  servingLabel?: string
  servingGrams?: number
  per: 'serving' | '100g'
  values: Partial<Record<NutrientKey, number>>
  found: string[]
}

type Target = 'g' | 'mg' | 'ug'

type Amount = { value: number; unit?: string; alt?: number; pct?: number }

type Spec = {
  key: NutrientKey | 'salt'
  target: Target
  re: RegExp
  reject?: (before: string, after: string) => boolean
  dv?: number
  ri?: number
}

const SPECS: Spec[] = [
  {
    key: 'satFat',
    target: 'g',
    re: /\b(?:of which\s+)?(?:saturated(?:\s+fat)?|saturates|sat\.?\s*fat)(?![a-z])/g,
    dv: 20,
    ri: 20,
  },
  {
    key: 'fat',
    target: 'g',
    re: /\b(?:total\s+)?fat(?![a-z])/g,
    reject: (before, after) => /(saturated|sat\.?|trans|from|mono|poly)[\s-]*$/.test(before) || /^\s*(cal|calories)\b/.test(after),
    dv: 78,
    ri: 70,
  },
  { key: 'cholesterol', target: 'mg', re: /\bcho[l1i]est[a-z1]*/g, dv: 300 },
  { key: 'sodium', target: 'mg', re: /\bsod[il1]um(?![a-z])/g, dv: 2300 },
  { key: 'salt', target: 'g', re: /\bsalt(?![a-z])/g, ri: 6 },
  {
    key: 'carbs',
    target: 'g',
    re: /\b(?:total\s+)?carb(?:ohydrates?|s|\.)?(?![a-z])/g,
    reject: (before) => /\bnet\s*$/.test(before),
    dv: 275,
    ri: 260,
  },
  { key: 'fiber', target: 'g', re: /\b(?:d[il1]etary\s+)?f[il1]b(?:er|re)s?(?![a-z])/g, dv: 28 },
  {
    key: 'sugar',
    target: 'g',
    re: /\b(?:total\s+)?sugars?(?![a-z])/g,
    reject: (before, after) => /\badded\s*$/.test(before) || /^\s*alcohols?\b/.test(after),
    ri: 90,
  },
  { key: 'protein', target: 'g', re: /\bprote[il1]ns?(?![a-z])/g, dv: 50, ri: 50 },
  { key: 'vitD', target: 'ug', re: /\bv[il1]t(?:am[il1]n|\.)?\s*d[23]?(?![a-z])/g },
  { key: 'vitC', target: 'mg', re: /\bv[il1]t(?:am[il1]n|\.)?\s*c(?![a-z])/g },
  { key: 'vitA', target: 'ug', re: /\bv[il1]t(?:am[il1]n|\.)?\s*a(?![a-z])/g },
  { key: 'calcium', target: 'mg', re: /\bca[l1i]c[il1]um(?![a-z])/g },
  { key: 'iron', target: 'mg', re: /\b[il1|]ron(?![a-z])/g },
  { key: 'potassium', target: 'mg', re: /\bpotass[il1]um(?![a-z])/g },
  { key: 'magnesium', target: 'mg', re: /\bmagnes[il1]um(?![a-z])/g },
  { key: 'caffeine', target: 'mg', re: /\bcaffeine(?![a-z])/g },
  { key: 'alcohol', target: 'g', re: /\balcohol(?![a-z])/g, reject: (before) => /sugar\s*$/.test(before) },
]

const FILLER = new Set([
  'less',
  'than',
  'per',
  'serving',
  'portion',
  'about',
  'approx',
  'kcal',
  'which',
  'total',
  'amount',
  'daily',
  'value',
  'includes',
  'contains',
  'container',
  'mcg',
  'cal',
  'equivalent',
])

const AMOUNT_RE =
  /(<|less than\s*)?(\d+(?:\.\d+)?|\.\d+)\s?(%|kcal|kca[l1i]|kj|mcg|mc9|ug|u9|mg|m9|mq|rng|iu|ml|grams?(?![a-z])|gr(?![a-z])|g(?![a-z])|q(?![a-z])|9(?![\d.%]))?/g

function normalize(raw: string): string {
  let t = raw
    .replace(/\r/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/[μµ]/g, 'u')
    .replace(/½/g, ' 1/2')
    .replace(/⅓/g, ' 1/3')
    .replace(/⅔/g, ' 2/3')
    .replace(/¼/g, ' 1/4')
    .replace(/¾/g, ' 3/4')
    .replace(/[‹«]/g, '<')
    .toLowerCase()
  for (let i = 0; i < 2; i++) {
    t = t.replace(/(\d)o(?!z)/g, '$10').replace(/(^|[^a-z])o(\d)/gm, '$10$2')
    t = t.replace(/(\d)[li](?=[\d.,/\s)%]|$|g\b|mg\b)/gm, '$11').replace(/(^|[^a-z\d])[li](?=[\d.,/])/gm, '$11')
  }
  t = t.replace(/(^|[^a-z\d])o\s?(?=(mg|g|mcg|%)(?![a-z]))/gm, '$10')
  t = t.replace(/\b([1-9]\d{0,2}),(\d{3})(?!\d)/g, '$1$2')
  t = t.replace(/(\d),(\d)/g, '$1.$2')
  t = t.replace(/(\d)[ \t]*\.[ \t]+(\d)/g, '$1.$2')
  t = t.replace(/[ \t]+/g, ' ')
  return t
}

function cutFootnotes(t: string): string {
  const markers = [
    /the\s*%\s*daily\s*value\s*(\(dv\)\s*)?tells/,
    /percent daily values? (are|is) based/,
    /your daily values? may be/,
    /calories:?\s*2000\s+2500/,
    /2000 calories? a day/,
    /reference intake of an average/,
  ]
  let end = t.length
  for (const m of markers) {
    const i = t.search(m)
    if (i > 0 && i < end) end = i
  }
  return t.slice(0, end)
}

function blocked(between: string): boolean {
  const words = between.match(/[a-z]{3,}/g) ?? []
  return words.some((w) => !FILLER.has(w))
}

function readAmount(rest: string): Amount | null {
  const text = rest.replace(/per\s*(100\s*(g|ml|9)|serving|portion)/g, ' ')
  AMOUNT_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = AMOUNT_RE.exec(text))) {
    if (blocked(text.slice(0, m.index))) return null
    const prev = text[m.index - 1]
    if (prev && /[a-z]/.test(prev) && !m[1]) continue
    const after = text.slice(m.index + m[0].length)
    if (m[3] === '%') continue
    if (!m[3] && /^\s*\/\s*\d/.test(after)) continue
    const digits = m[2]
    const half = m[1] ? 0.5 : 1
    const out: Amount = { value: parseFloat(digits) * half, unit: m[3] }
    if (!m[3] && digits.length > 1 && digits.endsWith('9') && !digits.slice(0, -1).endsWith('.')) {
      out.alt = parseFloat(digits.slice(0, -1)) * half
    }
    const pct = after.match(/^\s*(\d+(?:\.\d+)?)\s?%/)
    if (pct) out.pct = parseFloat(pct[1])
    return out
  }
  return null
}

function onlyFiller(rest: string): boolean {
  return !/\d/.test(rest) && !blocked(rest)
}

function unitOf(u: string | undefined, target: Target): Target | 'iu' | undefined {
  if (!u) return undefined
  if (/^(mcg|mc9|ug|u9)$/.test(u)) return 'ug'
  if (/^(mg|m9|mq|rng)$/.test(u)) return 'mg'
  if (u === 'iu') return 'iu'
  if (/^(g|gr|grams?|q|9|ml)$/.test(u)) return 'g'
  return target
}

function convert(v: number, from: Target | 'iu' | undefined, target: Target, key: string): number {
  const scale: Record<Target, number> = { g: 1, mg: 1e-3, ug: 1e-6 }
  if (from === 'iu') {
    if (key === 'vitD') return v / 40
    if (key === 'vitA') return v * 0.3
    return v
  }
  if (!from || from === target) return v
  return (v * scale[from]) / scale[target]
}

function findNutrient(lines: string[], spec: Spec): Amount | null {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    spec.re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = spec.re.exec(line))) {
      const before = line.slice(0, m.index)
      const rest = line.slice(m.index + m[0].length)
      if (spec.reject?.(before, rest)) continue
      const a = readAmount(rest)
      if (a) return a
      if (onlyFiller(rest) && i + 1 < lines.length) {
        const b = readAmount(lines[i + 1])
        if (b) return b
      }
    }
  }
  return null
}

function findKcal(lines: string[]): number | undefined {
  let kj: number | undefined
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const re = /\b(energy|calories|calorie|energie)\b/g
    let m: RegExpExecArray | null
    while ((m = re.exec(line))) {
      const before = line.slice(0, m.index)
      const rest = line.slice(m.index + m[0].length)
      if (/^\s*(from|a day|per day|diet)\b/.test(rest) || /(fat|from|\d)\s*$/.test(before)) continue
      const seg = onlyFiller(rest) && i + 1 < lines.length ? rest + ' ' + lines[i + 1] : rest
      const pair = seg.match(/kj\s*\/\s*kcal\D{0,6}(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/)
      if (pair) return parseFloat(pair[2])
      const kcal = seg.match(/(\d+(?:\.\d+)?)\s*(?:kcal|kca[l1i]|cal\b)/)
      if (kcal) return parseFloat(kcal[1])
      const kjm = seg.match(/(\d+(?:\.\d+)?)\s*kj\b/)
      if (kjm) {
        kj ??= parseFloat(kjm[1])
        continue
      }
      const a = readAmount(seg.replace(/\((kcal|kj)\)/g, ' '))
      if (!a) continue
      if (/kj/.test(seg.slice(0, 8)) && !/kcal/.test(seg.slice(0, 10))) {
        kj ??= a.value
        continue
      }
      if (!a.unit || /^kca/.test(a.unit)) {
        if (m[1] !== 'calories' && m[1] !== 'calorie' && a.value > 900 && !/kcal/.test(seg)) {
          kj ??= a.value
          continue
        }
        return a.value
      }
    }
  }
  const any = lines.join('\n').match(/(\d+(?:\.\d+)?)\s*kcal/)
  if (any) return parseFloat(any[1])
  if (kj != null) return kj / 4.184
  return undefined
}

function parseServing(lines: string[]): { label?: string; grams?: number } {
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/\bserv(?:ing|\.)?\s*s[il1]ze\s*[:.-]?\s*(.*)$/)
    if (!m) continue
    let rest = m[1].trim()
    if (!rest && i + 1 < lines.length) rest = lines[i + 1].trim()
    rest = rest
      .replace(/servings? per.*$/, '')
      .replace(/^[li](?=\s)/, '1')
      .trim()
    let grams: number | undefined
    let cut = rest.length
    const g = rest.match(/(\d+(?:\.\d+)?)\s*(?:grams?|gr?|ml)(?![a-z])/)
    if (g) {
      grams = parseFloat(g[1])
      cut = g.index ?? cut
    } else {
      const p = rest.match(/\((?:about\s*)?(\d+(?:\.\d+)?)\s?9\s*\)/)
      const bare = rest.match(/^(\d+)9$/)
      if (p) {
        grams = parseFloat(p[1])
        cut = p.index ?? cut
      } else if (bare) {
        grams = parseFloat(bare[1])
        cut = 0
      }
    }
    const paren = rest.indexOf('(')
    if (paren >= 0 && paren < cut) cut = paren
    let label = rest
      .slice(0, cut)
      .replace(/\babout\s*$/, '')
      .replace(/[^a-z0-9/.\s-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s.:-]+|[\s.:/-]+$/g, '')
      .trim()
    if (!/[a-z]/.test(label)) label = ''
    if (label && !/^\d/.test(label)) label = '1 ' + label
    if (label.length > 32) label = label.slice(0, 32).trim()
    if (grams != null && !(grams > 0 && grams < 2000)) grams = undefined
    if (grams != null || label) return { label: label || undefined, grams }
  }
  const text = lines.join(' ')
  const named = text.match(/\bper\s+(?:1\s+)?([a-z]+(?:\s[a-z]+)?)\s*\(\s*(\d+(?:\.\d+)?)\s*(?:g|ml)\s*\)/)
  if (named && parseFloat(named[2]) !== 100) {
    const word = named[1]
    return { label: word === 'serving' || word === 'portion' ? undefined : '1 ' + word, grams: parseFloat(named[2]) }
  }
  const plain = text.match(/\bper\s+(\d+(?:\.\d+)?)\s*(?:g|ml)\b\s*(?:serving|portion|bar|pack|biscuit|slice|bottle|can)?/g)
  for (const p of plain ?? []) {
    const pm = p.match(/per\s+(\d+(?:\.\d+)?)\s*(?:g|ml)\b\s*([a-z]+)?/)
    if (!pm) continue
    const n = parseFloat(pm[1])
    if (n === 100) continue
    const word = pm[2]
    return { label: word && word !== 'serving' && word !== 'portion' ? '1 ' + word : undefined, grams: n }
  }
  return {}
}

function detectPer(lines: string[]): 'serving' | '100g' {
  const text = lines.join('\n')
  const hundred = text.search(/(?:\b(?:per|in|pour|je)|\/)\s*100\s*(g|ml|gr|9)\b/)
  let headerHundred = -1
  let offset = 0
  for (const line of lines) {
    if (headerHundred < 0 && /\b100\s*(g|ml)\b/.test(line) && !/serv|fat|carb|protein|sugar|sodium|salt|fib|energy|calor/.test(line)) headerHundred = offset
    offset += line.length + 1
  }
  const h = [hundred, headerHundred].filter((x) => x >= 0)
  if (!h.length) return 'serving'
  const first100 = Math.min(...h)
  const serving = text.search(/(per|amount per)\s*(serving|portion)|calories per serving/)
  if (serving >= 0 && serving < first100) return 'serving'
  return '100g'
}

function pctOff(value: number, pct: number, base: number): number {
  const calc = (value / base) * 100
  return Math.abs(Math.log((calc + 0.5) / (pct + 0.5)))
}

export function parseLabel(raw: string): ParsedLabel {
  const text = cutFootnotes(normalize(raw))
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const per = detectPer(lines)
  const serving = parseServing(lines)
  const amounts: Partial<Record<Spec['key'], Amount>> = {}
  const specs: Partial<Record<Spec['key'], Spec>> = {}
  for (const spec of SPECS) {
    const a = findNutrient(lines, spec)
    if (!a) continue
    if (spec.target !== 'g' && a.unit === '9') a.unit = undefined
    if (spec.target !== 'g' || (a.unit && unitOf(a.unit, spec.target) !== 'g')) a.alt = undefined
    amounts[spec.key] = a
    specs[spec.key] = spec
  }

  const kcal = findKcal(lines)

  for (const key of Object.keys(amounts) as Spec['key'][]) {
    const a = amounts[key]!
    if (a.alt == null || a.pct == null) continue
    const spec = specs[key]!
    const base = per === '100g' ? spec.ri : spec.dv
    if (!base) continue
    const altOff = pctOff(a.alt, a.pct, base)
    if (altOff <= 0.4 || altOff < pctOff(a.value, a.pct, base)) a.value = a.alt
    a.alt = undefined
  }

  const macroKeys = (['protein', 'carbs', 'fat'] as const).filter((k) => amounts[k]?.alt != null)
  if (kcal != null && kcal > 0 && macroKeys.length) {
    let best = Infinity
    let pick = 0
    for (let mask = 0; mask < 1 << macroKeys.length; mask++) {
      const v = (k: 'protein' | 'carbs' | 'fat') => {
        const a = amounts[k]
        if (!a) return 0
        const i = macroKeys.indexOf(k)
        return i >= 0 && mask & (1 << i) ? a.alt! : a.value
      }
      const err = Math.abs(v('protein') * 4 + v('carbs') * 4 + v('fat') * 9 - kcal)
      if (err < best - 0.5 || (Math.abs(err - best) <= 0.5 && mask > pick)) {
        best = Math.min(best, err)
        pick = mask
      }
    }
    macroKeys.forEach((k, i) => {
      const a = amounts[k]!
      if (pick & (1 << i)) a.value = a.alt!
      a.alt = undefined
    })
  }

  for (const key of Object.keys(amounts) as Spec['key'][]) {
    const a = amounts[key]!
    if (a.alt == null) continue
    a.value = a.alt
    a.alt = undefined
  }

  const values: Partial<Record<NutrientKey, number>> = {}
  const found: string[] = []
  const round = (v: number) => Math.round(v * 100) / 100
  if (kcal != null && kcal >= 0 && kcal < 5000) {
    values.kcal = round(kcal)
    found.push('kcal')
  }
  for (const spec of SPECS) {
    const a = amounts[spec.key]
    if (!a || spec.key === 'salt') continue
    values[spec.key] = round(convert(a.value, unitOf(a.unit, spec.target), spec.target, spec.key))
    found.push(spec.key)
  }
  if (values.sodium == null && amounts.salt) {
    const saltG = convert(amounts.salt.value, unitOf(amounts.salt.unit, 'g'), 'g', 'salt')
    values.sodium = round(saltG * 400)
    found.push('sodium')
  }
  if (serving.grams != null || serving.label) found.push('serving')
  return { servingLabel: serving.label, servingGrams: serving.grams, per, values, found }
}
