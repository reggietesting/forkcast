import { useMemo, useState } from 'react'
import type { AppState, Food, Portion } from '../../types'
import { setState, uid, useAppState } from '../../store'
import { addDays, formatShort, range, today } from '../../dates'
import { Card, Chip, Empty, confirmAction } from '../../ui/kit'
import { toast } from '../../ui/nav'
import { IconCheck, IconClose, IconShare } from './common'

type Agg = { name: string; grams: number; counts: Map<string, number> }

export function groceryName(food: Food): string {
  if (food.source !== 'local' && food.source !== 'usda') return food.brand ? `${food.name} (${food.brand})` : food.name
  const parts = food.name.split(/,\s*/)
  const first = parts[0]
  const second = parts[1]
  const cap = (t: string) => `${t.charAt(0).toUpperCase()}${t.slice(1)}`
  if (second && /^(spices|fish|beverages|snacks|cereals|candies|nuts|seeds|crustaceans|mollusks)$/i.test(first)) return cap(second)
  if (
    second &&
    !first.includes(' ') &&
    second.split(' ').length <= 2 &&
    !/\b(raw|cooked|nfs|ns|boiled|baked|roasted|fried|grilled|from|with|without|canned|frozen|prepared|plain|regular|fresh|dry|dried|unprepared|unenriched|enriched)\b/i.test(second)
  ) {
    return `${cap(second.toLowerCase())} ${first.toLowerCase()}`
  }
  return first
}

function formatWeight(g: number): string {
  if (g < 2) return 'a little'
  const lb = g / 453.6
  const imperial = lb >= 1 ? `${lb.toFixed(1)} lb` : `${(g / 28.35).toFixed(1)} oz`
  const metric = g >= 1000 ? `${(g / 1000).toFixed(2).replace(/0$/, '')} kg` : `${Math.round(g)} g`
  return `${metric} (${imperial})`
}

function addPortion(map: Map<string, Agg>, p: Portion, factor: number, s: AppState, depth: number) {
  if (p.food.source === 'quick') return
  if (p.food.id.startsWith('r:') && depth < 4) {
    const r = s.recipes.find((x) => `r:${x.id}` === p.food.id)
    if (r) {
      const raw = r.items.reduce((a, i) => a + i.grams, 0)
      const total = r.cookedGrams && r.cookedGrams > 0 ? r.cookedGrams : raw
      if (total > 0) {
        const scale = (p.grams * factor) / total
        r.items.forEach((i) => addPortion(map, i, scale, s, depth + 1))
        return
      }
    }
  }
  const name = groceryName(p.food)
  const key = name.toLowerCase()
  const cur = map.get(key) ?? { name, grams: 0, counts: new Map<string, number>() }
  if (p.food.gramsKnown) cur.grams += p.grams * factor
  else {
    const label = p.servingLabel.replace(/^1\s+/, '')
    cur.counts.set(label, (cur.counts.get(label) ?? 0) + p.qty * factor)
  }
  map.set(key, cur)
}

export function buildGroceryLines(s: AppState, start: string, days: number): string[] {
  const map = new Map<string, Agg>()
  for (const d of range(start, addDays(start, days - 1))) for (const item of s.plan[d] ?? []) addPortion(map, item, 1, s, 0)
  return [...map.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((a) => {
      const parts: string[] = []
      if (a.grams > 0) parts.push(formatWeight(a.grams))
      for (const [label, n] of a.counts) parts.push(`${Math.round(n * 10) / 10} × ${label}`)
      return `${a.name} — ${parts.join(' + ')}`
    })
}

function nameOf(text: string) {
  return text.split(' — ')[0].trim().toLowerCase()
}

export function Groceries() {
  const s = useAppState()
  const [days, setDays] = useState(3)
  const [text, setText] = useState('')
  const start = today()
  const planned = useMemo(() => range(start, addDays(start, days - 1)).reduce((a, d) => a + (s.plan[d]?.length ?? 0), 0), [s, start, days])
  const list = useMemo(() => [...s.grocery.filter((g) => !g.checked), ...s.grocery.filter((g) => g.checked)], [s.grocery])
  const checkedCount = s.grocery.filter((g) => g.checked).length

  const build = () => {
    const lines = buildGroceryLines(s, start, days)
    if (!lines.length) {
      toast(`Nothing planned in the next ${days} days`)
      return
    }
    let added = 0
    let updated = 0
    setState((st) => {
      for (const line of lines) {
        if (st.grocery.some((g) => g.text === line)) continue
        const same = st.grocery.find((g) => !g.checked && nameOf(g.text) === nameOf(line) && g.text.includes(' — '))
        if (same) {
          same.text = line
          updated++
        } else {
          st.grocery.push({ id: uid(), text: line, checked: false })
          added++
        }
      }
    })
    toast(added || updated ? [added ? `Added ${added}` : '', updated ? `updated ${updated}` : ''].filter(Boolean).join(', ') : 'Your list is already up to date')
  }

  const addManual = () => {
    const t = text.trim()
    if (!t) return
    setState((st) => {
      if (!st.grocery.some((g) => g.text.toLowerCase() === t.toLowerCase() && !g.checked)) st.grocery.unshift({ id: uid(), text: t, checked: false })
    })
    setText('')
  }

  const toggle = (id: string) =>
    setState((st) => {
      const g = st.grocery.find((x) => x.id === id)
      if (g) g.checked = !g.checked
    })

  const remove = (id: string) =>
    setState((st) => {
      st.grocery = st.grocery.filter((x) => x.id !== id)
    })

  const share = async () => {
    const open = s.grocery.filter((g) => !g.checked)
    const items = open.length ? open : s.grocery
    if (!items.length) return
    const body = items.map((g) => `• ${g.text}`).join('\n')
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Groceries', text: body })
        return
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(body)
      toast('List copied')
    } catch {
      toast('Couldn’t share or copy the list')
    }
  }

  return (
    <>
      <Card
        title={
          <span>
            <span className="idx">01</span>
            Build from plan
          </span>
        }
      >
        <div className="chips">
          {[3, 7].map((n) => (
            <Chip key={n} on={days === n} onClick={() => setDays(n)}>
              {n} days
            </Chip>
          ))}
        </div>
        <div className="muted small plan-gap">
          {planned
            ? `${planned} planned ${planned === 1 ? 'item' : 'items'} from ${formatShort(start)} to ${formatShort(addDays(start, days - 1))}. Recipes are split into their ingredients.`
            : `Nothing planned from ${formatShort(start)} to ${formatShort(addDays(start, days - 1))} yet. Add foods on the Meal plan tab first.`}
        </div>
        <button className="btn primary block" disabled={!planned} onClick={build}>
          Add to grocery list
        </button>
      </Card>

      <form
        className="plan-add-row"
        onSubmit={(e) => {
          e.preventDefault()
          addManual()
        }}
      >
        <div className="search">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add an item, e.g. paper towels" enterKeyHint="done" />
        </div>
        <button className="btn" type="submit" disabled={!text.trim()}>
          Add
        </button>
      </form>

      <Card
        title={
          <span>
            <span className="idx">02</span>
            Shopping list
            <span className="plan-title-meta">{s.grocery.length ? `${s.grocery.length - checkedCount} left` : ''}</span>
          </span>
        }
        right={
          s.grocery.length > 0 && (
            <button className="link plan-share" onClick={share} aria-label="Share list">
              <IconShare /> Share
            </button>
          )
        }
      >
        {list.map((g) => (
          <div key={g.id} className={`row tappable grocery-item ${g.checked ? 'checked' : ''}`} onClick={() => toggle(g.id)}>
            <span className="grocery-check">{g.checked && <IconCheck />}</span>
            <span className="grocery-text">{g.text}</span>
            <button
              className="grocery-del"
              aria-label="Remove item"
              onClick={(e) => {
                e.stopPropagation()
                remove(g.id)
              }}
            >
              <IconClose />
            </button>
          </div>
        ))}
        {!s.grocery.length && <Empty title="Your list is empty" sub="Build it from your meal plan or add items by hand." />}
      </Card>

      {s.grocery.length > 0 && (
        <div className="btn-row">
          <button
            className="btn"
            disabled={!checkedCount}
            onClick={() =>
              setState((st) => {
                st.grocery = st.grocery.filter((g) => !g.checked)
              })
            }
          >
            Clear checked
          </button>
          <button
            className="btn danger"
            onClick={() => {
              if (confirmAction('Clear the whole grocery list?'))
                setState((st) => {
                  st.grocery = []
                })
            }}
          >
            Clear all
          </button>
        </div>
      )}
    </>
  )
}
