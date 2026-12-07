import type { Food } from '../types'

export function editDistance(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev2: number[] = []
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1)
      cur.push(v)
    }
    prev2 = prev
    prev = cur
  }
  return prev[b.length]
}

export function allowedTypos(token: string): number {
  return token.length >= 7 ? 2 : token.length >= 4 ? 1 : 0
}

export function closeWord(token: string, word: string): boolean {
  if (word.startsWith(token)) return true
  const allowed = allowedTypos(token)
  if (!allowed) return false
  if (Math.abs(word.length - token.length) <= allowed && editDistance(token, word) <= allowed) return true
  return word.length > token.length && editDistance(token, word.slice(0, token.length)) <= allowed
}

function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

export function suggestQueries(query: string, found: Food[], limit = 2): string[] {
  const qWords = words(query)
  const vocab = new Map<string, number>()
  for (const f of found) for (const w of new Set(words(`${f.name} ${f.brand ?? ''}`))) vocab.set(w, (vocab.get(w) ?? 0) + 1)
  const unknown = qWords.filter((t) => t.length >= 4 && !vocab.has(t) && ![...vocab.keys()].some((w) => w.startsWith(t)))
  if (!unknown.length) return []
  const target = unknown[0]
  const allowed = Math.max(1, allowedTypos(target))
  const candidates = [...vocab.entries()]
    .filter(([w]) => w !== target && Math.abs(w.length - target.length) <= allowed && editDistance(target, w) <= allowed)
    .sort((a, b) => b[1] - a[1] || editDistance(target, a[0]) - editDistance(target, b[0]))
    .slice(0, limit)
    .map(([w]) => w)
  return candidates.map((c) => qWords.map((t) => (t === target ? c : t)).join(' '))
}
