import type { Serving } from '../../types'

export type Unit =
  | 'g'
  | 'kg'
  | 'oz'
  | 'lb'
  | 'ml'
  | 'l'
  | 'floz'
  | 'cup'
  | 'tbsp'
  | 'tsp'
  | 'clove'
  | 'slice'
  | 'large'
  | 'medium'
  | 'small'
  | 'piece'
  | 'pinch'
  | 'dash'
  | 'can'
  | 'stick'
  | 'scoop'
  | 'packet'
  | 'bunch'
  | 'head'
  | 'sprig'
  | 'handful'
  | 'leaf'

export type ParsedIngredient = {
  line: string
  qty: number
  unit?: Unit
  name: string
  itemGrams?: number
}

export type ResolvedAmount = {
  grams: number
  servingLabel: string
  qty: number
  how: 'weight' | 'serving' | 'volume' | 'count' | 'guess'
}

const UNIT_WORDS: [string, Unit][] = [
  ['g', 'g'],
  ['gr', 'g'],
  ['grs', 'g'],
  ['gm', 'g'],
  ['gms', 'g'],
  ['gram', 'g'],
  ['grams', 'g'],
  ['gramme', 'g'],
  ['grammes', 'g'],
  ['kg', 'kg'],
  ['kgs', 'kg'],
  ['kilo', 'kg'],
  ['kilos', 'kg'],
  ['kilogram', 'kg'],
  ['kilograms', 'kg'],
  ['oz', 'oz'],
  ['ounce', 'oz'],
  ['ounces', 'oz'],
  ['lb', 'lb'],
  ['lbs', 'lb'],
  ['pound', 'lb'],
  ['pounds', 'lb'],
  ['ml', 'ml'],
  ['mls', 'ml'],
  ['cc', 'ml'],
  ['milliliter', 'ml'],
  ['milliliters', 'ml'],
  ['millilitre', 'ml'],
  ['millilitres', 'ml'],
  ['l', 'l'],
  ['ltr', 'l'],
  ['liter', 'l'],
  ['liters', 'l'],
  ['litre', 'l'],
  ['litres', 'l'],
  ['c', 'cup'],
  ['cup', 'cup'],
  ['cups', 'cup'],
  ['tbsp', 'tbsp'],
  ['tbsps', 'tbsp'],
  ['tbs', 'tbsp'],
  ['tbl', 'tbsp'],
  ['tbls', 'tbsp'],
  ['tablespoon', 'tbsp'],
  ['tablespoons', 'tbsp'],
  ['tsp', 'tsp'],
  ['tsps', 'tsp'],
  ['teaspoon', 'tsp'],
  ['teaspoons', 'tsp'],
  ['clove', 'clove'],
  ['cloves', 'clove'],
  ['slice', 'slice'],
  ['slices', 'slice'],
  ['piece', 'piece'],
  ['pieces', 'piece'],
  ['pc', 'piece'],
  ['pcs', 'piece'],
  ['pinch', 'pinch'],
  ['pinches', 'pinch'],
  ['dash', 'dash'],
  ['dashes', 'dash'],
  ['can', 'can'],
  ['cans', 'can'],
  ['tin', 'can'],
  ['tins', 'can'],
  ['stick', 'stick'],
  ['sticks', 'stick'],
  ['scoop', 'scoop'],
  ['scoops', 'scoop'],
  ['packet', 'packet'],
  ['packets', 'packet'],
  ['package', 'packet'],
  ['packages', 'packet'],
  ['pkg', 'packet'],
  ['pouch', 'packet'],
  ['bunch', 'bunch'],
  ['bunches', 'bunch'],
  ['head', 'head'],
  ['heads', 'head'],
  ['sprig', 'sprig'],
  ['sprigs', 'sprig'],
  ['handful', 'handful'],
  ['handfuls', 'handful'],
  ['leaf', 'leaf'],
  ['leaves', 'leaf'],
]

const UNIT_MAP = new Map(UNIT_WORDS)

const SIZE_WORDS: Record<string, Unit> = {
  large: 'large',
  big: 'large',
  lg: 'large',
  jumbo: 'large',
  medium: 'medium',
  med: 'medium',
  small: 'small',
  sm: 'small',
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  half: 0.5,
  dozen: 12,
  couple: 2,
}

const WEIGHT_GRAMS: Partial<Record<Unit, number>> = {
  g: 1,
  kg: 1000,
  oz: 28.35,
  lb: 453.6,
  ml: 1,
  l: 1000,
  floz: 29.57,
}

const TSP_PER: Partial<Record<Unit, number>> = { cup: 48, tbsp: 3, tsp: 1 }

const LABEL_ALIASES: Partial<Record<Unit, string[]>> = {
  cup: ['cup', 'cups'],
  tbsp: ['tbsp', 'tablespoon', 'tablespoons', 'tbs'],
  tsp: ['tsp', 'teaspoon', 'teaspoons'],
  clove: ['clove', 'cloves'],
  slice: ['slice', 'slices'],
  large: ['large'],
  medium: ['medium'],
  small: ['small'],
  piece: ['piece', 'pieces', 'unit', 'each'],
  pinch: ['pinch'],
  dash: ['dash', 'pinch'],
  can: ['can', 'tin'],
  stick: ['stick'],
  scoop: ['scoop'],
  packet: ['packet', 'package', 'pouch', 'envelope'],
  bunch: ['bunch'],
  head: ['head'],
  sprig: ['sprig', 'sprigs'],
  handful: ['handful'],
  leaf: ['leaf', 'leaves'],
}

const DROP_PHRASES = [
  'to taste',
  'as needed',
  'at room temperature',
  'room temperature',
  'cut into',
  'plus more',
  'or more',
  'good quality',
  'bite sized',
  'bite size',
]

const DROP_WORDS = new Set([
  'chopped',
  'diced',
  'minced',
  'sliced',
  'thinly',
  'thickly',
  'finely',
  'roughly',
  'coarsely',
  'fresh',
  'freshly',
  'optional',
  'divided',
  'packed',
  'firmly',
  'lightly',
  'loosely',
  'softened',
  'melted',
  'peeled',
  'grated',
  'shredded',
  'crushed',
  'cubed',
  'halved',
  'quartered',
  'trimmed',
  'rinsed',
  'drained',
  'beaten',
  'whisked',
  'sifted',
  'boneless',
  'skinless',
  'about',
  'approximately',
  'approx',
  'heaping',
  'heaped',
  'level',
  'scant',
  'generous',
  'organic',
  'large',
  'medium',
  'small',
  'big',
  'pieces',
  'chunks',
  'cubes',
  'more',
  'taste',
  'juiced',
  'zested',
  'cooled',
  'warm',
  'cold',
  'of',
])

const FRACTIONS: Record<string, string> = {
  '½': '1/2',
  '⅓': '1/3',
  '⅔': '2/3',
  '¼': '1/4',
  '¾': '3/4',
  '⅕': '1/5',
  '⅖': '2/5',
  '⅗': '3/5',
  '⅘': '4/5',
  '⅙': '1/6',
  '⅚': '5/6',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8',
}

const NUM = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+[.,]\d+|\.\d+|\d+)`

function numberValue(text: string): number {
  const t = text.trim()
  const mixed = t.match(/^(\d+)\s+(\d+)\/(\d+)$/)
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Math.max(1, Number(mixed[3]))
  const frac = t.match(/^(\d+)\/(\d+)$/)
  if (frac) return Number(frac[1]) / Math.max(1, Number(frac[2]))
  if (/^\d{1,3},\d{3}$/.test(t)) return Number(t.replace(',', ''))
  return Number(t.replace(',', '.'))
}

function normalizeLine(line: string): string {
  let s = line.replace(/[⁄∕]/g, '/').replace(/ /g, ' ')
  s = s.replace(/(\d)?\s*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (_m, d: string | undefined, f: string) => (d ? `${d} ${FRACTIONS[f]}` : ` ${FRACTIONS[f]}`))
  s = s.replace(/^[\s\-–—*•·▢□☐✓✔>]+/, '')
  s = s.replace(/^\d+[.)]\s+(?=[\d.])/, '')
  return s.replace(/\s+/g, ' ').trim()
}

function readUnit(rest: string): { unit?: Unit; rest: string } {
  const fl = rest.match(/^(fl\.?\s*oz|fluid\s+ounces?)\.?(?=\s|$|[^a-z])/i)
  if (fl) return { unit: 'floz', rest: rest.slice(fl[0].length) }
  const m = rest.match(/^([A-Za-z]+)\.?(?=\s|$|[^A-Za-z])/)
  if (!m) return { rest }
  const word = m[1]
  if (word === 'T') return { unit: 'tbsp', rest: rest.slice(m[0].length) }
  if (word === 't') return { unit: 'tsp', rest: rest.slice(m[0].length) }
  const unit = UNIT_MAP.get(word.toLowerCase())
  if (!unit) return { rest }
  return { unit, rest: rest.slice(m[0].length) }
}

function readItemWeight(rest: string): { grams?: number; rest: string } {
  const re = new RegExp(String.raw`^\s*(?:[x×]\s*)?\(?\s*(${NUM})\s*-?\s*(g|grams?|kg|oz|ounces?|lbs?|pounds?|ml|l)\.?\s*\)?(?=\s|$|[^a-z])`, 'i')
  const m = rest.match(re)
  if (!m) return { rest }
  const unit = UNIT_MAP.get(m[2].toLowerCase())
  const per = unit ? WEIGHT_GRAMS[unit] : undefined
  if (!per) return { rest }
  return { grams: numberValue(m[1]) * per, rest: rest.slice(m[0].length) }
}

export function cleanName(raw: string): string {
  let s = raw.toLowerCase()
  s = s.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ')
  s = s.replace(/\bminced (beef|pork|lamb|turkey|chicken|meat|veal)\b/g, 'ground $1')
  s = s.replace(/\*/g, ' ')
  const parts = s
    .split(/[,;]| - | – | — /)
    .map((p) => p.trim())
    .filter(Boolean)
  let base = parts[0] ?? ''
  base = base.split(/\s+(?:or|for)\s+/)[0]
  for (const ph of DROP_PHRASES) base = base.split(ph).join(' ')
  const words = base
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-z0-9%]+|[^a-z0-9%]+$/g, ''))
    .filter((w) => w && !DROP_WORDS.has(w) && !/^\d+([.,/]\d+)?$/.test(w))
  while (words.length && ['and', 'or', 'with', 'into', 'in', 'then'].includes(words[words.length - 1])) words.pop()
  while (words.length && ['and', 'or', 'with', 'a', 'an', 'the'].includes(words[0])) words.shift()
  return words.join(' ').trim()
}

export function parseIngredientLine(line: string): ParsedIngredient | null {
  const original = line.trim()
  const s = normalizeLine(original)
  if (!s || !/[a-z]/i.test(s)) return null
  if (/:\s*$/.test(s)) return null
  if (/^(for (the|a)\b|ingredients\b|directions\b|method\b|instructions\b)/i.test(s) && !/\d/.test(s)) return null

  let rest = s
  let qty: number | undefined
  const numRe = new RegExp(String.raw`^(${NUM})(?:\s*(?:-|–|to|or)\s*(${NUM}))?`, 'i')
  const nm = rest.match(numRe)
  if (nm) {
    const a = numberValue(nm[1])
    const b = nm[2] ? numberValue(nm[2]) : undefined
    qty = b != null && b > a ? (a + b) / 2 : a
    rest = rest.slice(nm[0].length)
  } else {
    const wm = rest.match(/^(a\s+couple\s+of|a\s+half|a\s+dozen|half\s+a|half\s+an|[a-z]+)\b\s*/i)
    if (wm) {
      const key = wm[1].toLowerCase().replace(/\s+/g, ' ')
      const val =
        key === 'a couple of' ? 2 : key === 'a half' || key === 'half a' || key === 'half an' ? 0.5 : key === 'a dozen' ? 12 : NUMBER_WORDS[key]
      if (val != null) {
        qty = val
        rest = rest.slice(wm[0].length)
        const tail = rest.match(/^(dozen)\b\s*/i)
        if (tail) {
          qty *= 12
          rest = rest.slice(tail[0].length)
        }
      }
    }
  }
  rest = rest.trimStart()

  let itemGrams: number | undefined
  if (qty != null) {
    const iw = readItemWeight(rest)
    if (iw.grams != null && /^\s*\)?\s*[a-z]/i.test(iw.rest)) {
      const after = readUnit(iw.rest.trimStart())
      if (after.unit === 'can' || after.unit === 'packet' || after.unit === 'piece' || !after.unit) {
        itemGrams = iw.grams
        rest = after.unit ? after.rest : iw.rest
      }
    }
  }

  let unit: Unit | undefined
  let size: Unit | undefined
  if (itemGrams == null) {
    const sz = rest.match(/^([a-z]+)\b\s*/i)
    if (sz && SIZE_WORDS[sz[1].toLowerCase()]) {
      size = SIZE_WORDS[sz[1].toLowerCase()]
      rest = rest.slice(sz[0].length)
    }
    const u = readUnit(rest)
    if (u.unit) {
      unit = u.unit
      rest = u.rest
    } else if (size) {
      unit = size
    }
    if (unit && qty != null) {
      const alt = rest.match(new RegExp(String.raw`^\s*[\/(]\s*(?:about\s+)?(${NUM})\s*(g|grams?|kg|oz|ounces?|lbs?|ml)\.?\s*\)?`, 'i'))
      if (alt) {
        const au = UNIT_MAP.get(alt[2].toLowerCase())
        const per = au ? WEIGHT_GRAMS[au] : undefined
        if (per && WEIGHT_GRAMS[unit] == null) itemGrams = (numberValue(alt[1]) * per) / qty
        rest = rest.slice(alt[0].length)
      }
    }
  }
  rest = rest.replace(/^\s*\.?\s*(of\s+)?/i, '')

  let name = cleanName(rest)
  if (!unit && itemGrams == null) {
    const words = name.split(' ')
    const last = words[words.length - 1]
    const lastUnit = last ? UNIT_MAP.get(last) : undefined
    if (lastUnit && words.length > 1 && ['clove', 'slice', 'stick', 'piece', 'can', 'sprig', 'leaf', 'head', 'bunch'].includes(lastUnit)) {
      unit = lastUnit
      name = words.slice(0, -1).join(' ')
    }
  }
  if (!name) return null

  const lower = s.toLowerCase()
  if (qty == null) {
    qty = 1
    if (!unit && /\b(to taste|as needed|for garnish|optional)\b/.test(lower)) unit = 'pinch'
  }
  if (!(qty > 0)) qty = 1
  return { line: original, qty, unit, name, itemGrams }
}

export function parseIngredients(text: string): ParsedIngredient[] {
  return text
    .split(/\r?\n/)
    .map(parseIngredientLine)
    .filter((p): p is ParsedIngredient => !!p)
}

export function searchQueries(name: string): string[] {
  const words = name.split(/[\s-]+/).filter((w) => w && !['and', 'or', 'with', 'in', 'into', 'the', 'a', 'an', 'extra', 'virgin'].includes(w))
  const out: string[] = []
  const push = (q: string) => {
    const t = q.trim()
    if (t && !out.includes(t)) out.push(t)
  }
  if (/\band\b/.test(name)) {
    push(name)
    push(name.split(/\s+and\s+/)[0])
  }
  const singular = (w: string) => (w.endsWith('oes') ? w.slice(0, -2) : w.endsWith('ies') && w.length > 4 ? w.slice(0, -3) + 'y' : w.endsWith('s') && !w.endsWith('ss') && w.length > 3 ? w.slice(0, -1) : w)
  push(words.join(' '))
  push(words.map(singular).join(' '))
  for (let i = 1; i < words.length; i++) {
    push(words.slice(i).join(' '))
    push(words.slice(i).map(singular).join(' '))
  }
  for (let i = words.length - 1; i > 0; i--) push(words.slice(0, i).join(' '))
  return out
}

export function pickBest<T extends { name: string; servings: Serving[] }>(hits: T[], p: Pick<ParsedIngredient, 'name' | 'unit'>): T | undefined {
  const want = p.name.toLowerCase()
  const tokens = want.split(/[^a-z]+/).filter((w) => w.length > 1 && !['and', 'or', 'with', 'of'].includes(w))
  const head = tokens[tokens.length - 1] ?? ''
  const forms = (t: string) => [t, t + 's', t + 'es', t.replace(/(es|s)$/, ''), t.replace(/ies$/, 'y')]
  const prepared = /\b(cooked|boiled|baked|fried|roasted|grilled|steamed|canned|dried|smoked|toasted|frozen|mashed)\b/.test(want)
  const aliases = p.unit ? LABEL_ALIASES[p.unit] : undefined
  const dish = /\b(sandwich|salad|soup|casserole|pie|cake|sauce|dip|dressing|candy|cookie|muffin|bar|melon|stew|burrito|pizza)\b/
  const off = /\b(meatless|imitation|substitute|vegetarian|vegan|gluten-free|low sodium|reduced sodium|fat free|light|diet|turkey|coated|pickled|creamed|deviled|benedict|glutinous)\b/
  let best: T | undefined
  let bestScore = -Infinity
  hits.slice(0, 20).forEach((h, i) => {
    const n = h.name.toLowerCase()
    const words = n.split(/[^a-z]+/).filter(Boolean)
    const first = n.split(',')[0]
    let score = -i * 0.3
    for (const t of tokens) if (forms(t).some((f) => words.includes(f))) score += 1.5
    if (head && forms(head).some((f) => first.split(/[^a-z]+/).includes(f))) score += 2
    if (!prepared && /\braw\b/.test(n)) score += 1.5
    if (!prepared && /\b(cooked|fried|baked|roasted|scrambled|stewed|breaded|battered|microwaved)\b/.test(n)) score -= 1
    if (/\b(fast food|restaurant|baby food|infant|toddler|school|from frozen|frozen meal)\b/.test(n)) score -= 3
    if (/skin( \/ coating)? eaten|with sauce/.test(n) && !/\bskin\b|sauce/.test(want)) score -= 1.5
    if (/\b(with|and|in)\b/.test(first) && !/\b(with|and|in)\b/.test(want)) score -= 2.5
    const dm = n.match(dish)
    if (dm && !want.includes(dm[1])) score -= 3
    for (const m of n.match(new RegExp(off.source, 'g')) ?? []) if (!want.includes(m)) score -= 3
    if (aliases && h.servings.some((s) => aliases.some((a) => labelWords(s.label).includes(a)))) score += 2
    if (score > bestScore) {
      bestScore = score
      best = h
    }
  })
  return best
}

function labelWords(label: string): string[] {
  return label.toLowerCase().split(/[^a-z]+/).filter(Boolean)
}

function labelCount(label: string): number {
  const m = label.trim().match(/^(\d+(?:\.\d+)?|\d+\/\d+)\s/)
  if (!m) return 1
  const n = numberValue(m[1])
  return n > 0 ? n : 1
}

const VOLUME_OR_WEIGHT = new Set(['cup', 'cups', 'tbsp', 'tsp', 'tablespoon', 'tablespoons', 'teaspoon', 'teaspoons', 'oz', 'lb', 'ml', 'fl', 'cubic', 'inch', 'quart', 'pint', 'gallon', 'yields', 'dry'])
const COUNTY = new Set(['whole', 'fruit', 'each', 'piece', 'item', 'unit', 'regular', 'medium', 'egg'])

function fromServing(qty: number, s: Serving, how: ResolvedAmount['how']): ResolvedAmount {
  const n = labelCount(s.label)
  const per = s.grams / n
  if (n === 1) return { grams: qty * s.grams, servingLabel: s.label, qty, how }
  const grams = qty * per
  return { grams, servingLabel: 'g', qty: Math.round(grams), how }
}

function asGrams(grams: number, how: ResolvedAmount['how']): ResolvedAmount {
  return { grams, servingLabel: 'g', qty: Math.round(grams * 10) / 10, how }
}

export function resolveAmount(p: Pick<ParsedIngredient, 'qty' | 'unit' | 'name' | 'itemGrams'>, servings: Serving[]): ResolvedAmount {
  const qty = p.qty
  if (p.itemGrams != null) return asGrams(qty * p.itemGrams, 'weight')
  const unit = p.unit
  if (unit === 'oz') return { grams: qty * 28.35, servingLabel: 'oz', qty, how: 'weight' }
  const weight = unit ? WEIGHT_GRAMS[unit] : undefined
  if (weight) return asGrams(qty * weight, 'weight')

  const aliases = unit ? LABEL_ALIASES[unit] : undefined
  const nameTokens = p.name
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 2)
    .flatMap((w) => [w, w.replace(/(es|s)$/, '')])

  if (aliases) {
    const scored = servings
      .map((s, i) => {
        const words = labelWords(s.label)
        if (!aliases.some((a) => words.includes(a))) return null
        let score = 0
        if (labelCount(s.label) === 1) score += 4
        if (aliases.includes(words[0] ?? '')) score += 3
        if (nameTokens.some((t) => words.includes(t))) score += 3
        if (unit !== 'small' && unit !== 'large' && (words.includes('medium') || words.includes('regular'))) score += 1
        if (TSP_PER[unit!] == null && words.some((w) => VOLUME_OR_WEIGHT.has(w))) score -= 5
        score -= s.label.length / 40
        score -= i * 0.01
        return { s, score }
      })
      .filter((x): x is { s: Serving; score: number } => !!x)
      .sort((a, b) => b.score - a.score)
    if (scored.length) return fromServing(qty, scored[0].s, 'serving')
  }

  const tsp = unit ? TSP_PER[unit] : undefined
  if (tsp != null) {
    for (const s of servings) {
      const words = labelWords(s.label)
      for (const [u, list] of [
        ['cup', LABEL_ALIASES.cup!],
        ['tbsp', LABEL_ALIASES.tbsp!],
        ['tsp', LABEL_ALIASES.tsp!],
      ] as [Unit, string[]][]) {
        if (list.some((a) => words.includes(a)) && !words.includes('yields') && !words.includes('dry')) {
          const perTsp = s.grams / labelCount(s.label) / TSP_PER[u]!
          return asGrams(qty * tsp * perTsp, 'volume')
        }
      }
    }
    return asGrams(qty * tsp * 5, 'guess')
  }

  if (unit === 'pinch' || unit === 'dash') return asGrams(qty * 0.4, 'guess')
  if (unit === 'can') return asGrams(qty * 400, 'guess')
  if (unit === 'stick' && /butter|margarine/.test(p.name)) return asGrams(qty * 113, 'guess')

  if (servings.length) {
    const scored = servings
      .map((s, i) => {
        const words = labelWords(s.label)
        let score = 0
        if (nameTokens.some((t) => words.includes(t))) score += 6
        if (words.some((w) => COUNTY.has(w))) score += 3
        if (words.includes('medium')) score += 1
        if (words.some((w) => VOLUME_OR_WEIGHT.has(w))) score -= 8
        if (words.includes('slice') && unit !== 'slice') score -= 2
        if (labelCount(s.label) === 1) score += 1
        score -= i * 0.01
        return { s, score }
      })
      .sort((a, b) => b.score - a.score)
    const best = scored[0].score > 0 ? scored[0].s : servings[0]
    return fromServing(qty, best, 'count')
  }
  return asGrams(qty * 100, 'guess')
}
