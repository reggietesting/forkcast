import { useEffect, useMemo, useRef, useState } from 'react'
import type { Food, Meal, Nutrients, Portion } from '../types'
import { SheetPage, Row, Chip, Empty, NumberField, TextField, Card } from '../ui/kit'
import { openSheet, closeSheet, toast } from '../ui/nav'
import { IconBarcode, IconBolt, IconLabel, IconSearch, IconPlus } from '../ui/icons'
import { useAppState } from '../store'
import { searchLocal } from '../food/local'
import { searchOff, searchUsdaBranded, RateLimited, fuzzify } from '../food/remote'
import { suggestQueries } from '../food/fuzzy'
import { frequentFoods, myFoods, quickPortion, recentFoods, searchMine, suggestedFor } from '../food/library'
import { FoodDetail, MEALS, MacroDots, SourceBadge, defaultPortion } from './FoodDetail'
import { fmt, portionNutrients, describePortion, totalOf } from '../nutrients'
import { logPortion, logPortions } from '../actions'
import { openBarcodeScanner, openLabelScanner, openCustomFoodEditor } from '../features/scan/scan'
import { openEatingOut } from '../features/plan/eatingOut'
import { openRestaurants, openMenuItem } from '../features/restaurants/restaurants'
import { searchMenus, itemKcal, type MenuHit } from '../features/restaurants/data'

type Tab = 'search' | 'recent' | 'frequent' | 'favorites' | 'mine' | 'meals'

export type PickHandler = (p: Portion, meal: Meal) => void

export function openAddFood(date: string, meal: Meal, onPick?: PickHandler, pickLabel?: string) {
  openSheet(<AddFood date={date} meal={meal} onPick={onPick} pickLabel={pickLabel} />)
}

export function openFood(food: Food, date: string, meal: Meal, onPick?: PickHandler, pickLabel?: string, initial?: Portion) {
  openSheet(<FoodDetail food={food} date={date} meal={meal} onPick={onPick} pickLabel={pickLabel} initial={initial} />)
}

function FoodRow(props: { food: Food; portion?: Portion; onClick: () => void; onQuick?: () => void }) {
  const p = props.portion ?? defaultPortion(props.food)
  const n = portionNutrients(p)
  return (
    <Row
      onClick={props.onClick}
      title={
        <>
          {props.food.name}
          <SourceBadge food={props.food} />
        </>
      }
      sub={
        <>
          {props.food.brand ? `${props.food.brand} · ` : ''}
          {describePortion(p)} · <MacroDots n={n} />
        </>
      }
      right={
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="num" style={{ fontWeight: 700 }}>
            {fmt(n.kcal)}
          </span>
          {props.onQuick && (
            <button
              className="icon-btn"
              style={{ width: 32, height: 32, color: 'var(--accent)' }}
              onClick={(e) => {
                e.stopPropagation()
                props.onQuick!()
              }}
              aria-label="Quick log"
            >
              <IconPlus />
            </button>
          )}
        </div>
      }
    />
  )
}

function interleave(a: Food[], b: Food[]): Food[] {
  const list: Food[] = []
  const seen = new Set<string>()
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    for (const f of [a[i], b[i]]) {
      if (!f) continue
      const key = `${f.name}|${f.brand ?? ''}`.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      list.push(f)
    }
  }
  return list
}

export function AddFood(props: { date: string; meal: Meal; onPick?: PickHandler; pickLabel?: string }) {
  const s = useAppState()
  const [meal, setMeal] = useState<Meal>(props.meal)
  const [q, setQ] = useState('')
  const [tab, setTab] = useState<Tab>('search')
  const [local, setLocal] = useState<Food[]>([])
  const [remote, setRemote] = useState<Food[]>([])
  const [remoteState, setRemoteState] = useState<'idle' | 'loading' | 'done' | 'error' | 'limited'>('idle')
  const abortRef = useRef<AbortController | null>(null)

  const [didYouMean, setDidYouMean] = useState<string[]>([])
  const [menuHits, setMenuHits] = useState<MenuHit[]>([])
  const mine = useMemo(() => searchMine(s, q), [s, q])

  useEffect(() => {
    const query = q.trim()
    if (!query) {
      setLocal([])
      setRemote([])
      setRemoteState('idle')
      setDidYouMean([])
      setMenuHits([])
      return
    }
    const t1 = window.setTimeout(() => {
      searchLocal(query).then(setLocal)
      searchMenus(query, 6).then(setMenuHits)
    }, 120)
    const t2 = window.setTimeout(() => {
      if (query.length < 3) return
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      setRemoteState('loading')
      setDidYouMean([])
      const run = async () => {
        const [off, usda] = await Promise.allSettled([searchOff(query, ac.signal), searchUsdaBranded(query, ac.signal)])
        if (ac.signal.aborted) return
        const a = off.status === 'fulfilled' ? off.value : []
        const b = usda.status === 'fulfilled' ? usda.value : []
        let list = interleave(a, b)
        const limited = usda.status === 'rejected' && usda.reason instanceof RateLimited
        const failed = off.status === 'rejected' && usda.status === 'rejected'
        if (list.length < 4 && !failed && fuzzify(query) !== query) {
          setRemote(list)
          const [fo, fu] = await Promise.allSettled([searchOff(query, ac.signal, true), searchUsdaBranded(query, ac.signal, true)])
          if (ac.signal.aborted) return
          const fa = fo.status === 'fulfilled' ? fo.value : []
          const fb = fu.status === 'fulfilled' ? fu.value : []
          setDidYouMean(suggestQueries(query, [...fb, ...fa]))
          list = interleave([...a, ...fa], [...b, ...fb])
        }
        setRemote(list)
        setRemoteState(failed ? (limited ? 'limited' : 'error') : limited ? 'limited' : 'done')
      }
      run()
    }, 550)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [q])

  const open = (f: Food, initial?: Portion) => openFood(f, props.date, meal, props.onPick, props.pickLabel, initial)
  const quickLog = (p: Portion) => {
    if (props.onPick) {
      props.onPick(p, meal)
      toast('Added')
      return
    }
    logPortion(props.date, meal, p)
    toast(`Logged ${p.food.name}`)
  }

  const suggestions = useMemo(() => suggestedFor(s, meal), [s, meal])
  const recents = useMemo(() => recentFoods(s), [s])
  const frequents = useMemo(() => frequentFoods(s), [s])
  const favFoods = useMemo(() => {
    const byId = new Map<string, Food>()
    for (const f of myFoods(s)) byId.set(f.id, f)
    for (const e of s.diary) byId.set(e.food.id, e.food)
    return s.favorites.map((id) => byId.get(id)).filter((f): f is Food => !!f)
  }, [s])
  const lastPortion = useMemo(() => new Map(recents.map((u) => [u.food.id, u.lastPortion])), [recents])

  const searching = q.trim().length > 0

  return (
    <SheetPage title={props.onPick ? props.pickLabel ?? 'Pick food' : 'Add food'}>
      <div className="chips" style={{ marginBottom: 8 }}>
        {MEALS.map((m) => (
          <Chip key={m.value} on={meal === m.value} onClick={() => setMeal(m.value)}>
            {m.label}
          </Chip>
        ))}
      </div>
      <div className="search" style={{ marginBottom: 10 }}>
        <IconSearch />
        <input placeholder="Search foods, brands…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={false} enterKeyHint="search" />
        {q && (
          <button className="link" onClick={() => setQ('')}>
            Clear
          </button>
        )}
      </div>
      <div className="grid3" style={{ marginBottom: 12 }}>
        <button className="btn" onClick={() => openBarcodeScanner((f) => open(f))}>
          <IconBarcode /> Scan
        </button>
        <button className="btn" onClick={() => openLabelScanner((f) => open(f))}>
          <IconLabel /> Label
        </button>
        <button className="btn" onClick={() => openSheet(<QuickAdd onDone={(p) => quickLog(p)} />)}>
          <IconBolt /> Quick
        </button>
      </div>
      <button className="btn block rs-entry" style={{ marginBottom: 14 }} onClick={() => openRestaurants(props.date, meal, props.onPick, props.pickLabel)}>
        Fast food &amp; restaurant menus
      </button>

      {!searching && (
        <div className="chips" style={{ marginBottom: 6 }}>
          {(
            [
              ['search', 'Suggested'],
              ['recent', 'Recent'],
              ['frequent', 'Frequent'],
              ['favorites', 'Favorites'],
              ['mine', 'My foods'],
              ['meals', 'Meals'],
            ] as [Tab, string][]
          ).map(([t, l]) => (
            <Chip key={t} on={tab === t} onClick={() => setTab(t)}>
              {l}
            </Chip>
          ))}
        </div>
      )}

      {searching ? (
        <>
          {didYouMean.length > 0 && (
            <div className="notice" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span>Did you mean</span>
              {didYouMean.map((d) => (
                <button key={d} className="chip on" onClick={() => setQ(d)}>
                  {d}
                </button>
              ))}
            </div>
          )}
          {mine.length > 0 && (
            <Card title="Yours">
              {mine.map((f) => (
                <FoodRow key={f.id} food={f} portion={lastPortion.get(f.id)} onClick={() => open(f, lastPortion.get(f.id))} onQuick={() => quickLog(lastPortion.get(f.id) ?? defaultPortion(f))} />
              ))}
            </Card>
          )}
          {menuHits.length > 0 && (
            <Card title="Restaurant menus">
              {menuHits.map((h) => (
                <Row
                  key={`${h.chain.id}:${h.item.id}`}
                  onClick={() => openMenuItem(h.chain, h.item, props.date, meal, props.onPick, props.pickLabel)}
                  title={
                    <>
                      {h.item.name}
                      <span className="badge-src">MENU</span>
                    </>
                  }
                  sub={`${h.chain.name}${h.item.sizes.length > 1 ? ` · ${h.item.sizes.length} sizes` : ''}`}
                  right={<span className="num" style={{ fontWeight: 700 }}>{fmt(itemKcal(h.item))}</span>}
                />
              ))}
            </Card>
          )}
          <Card title="Common foods">
            {local.length ? local.slice(0, 25).map((f) => <FoodRow key={f.id} food={f} onClick={() => open(f)} />) : <div className="loading">No matches in the built-in list</div>}
          </Card>
          <Card title="Brands & packaged">
            {remoteState === 'loading' && <div className="loading">Searching online…</div>}
            {remoteState === 'error' && <div className="loading">Couldn’t reach the online databases. Built-in foods still work offline.</div>}
            {remoteState === 'limited' && (
              <div className="notice">The shared USDA key hit its hourly limit. Add your own free key in More → Settings for unlimited brand search.</div>
            )}
            {q.trim().length < 3 && <div className="loading">Type 3+ letters to search brands</div>}
            {remote.map((f) => (
              <FoodRow key={f.id} food={f} onClick={() => open(f)} />
            ))}
            {remoteState === 'done' && !remote.length && <div className="loading">No packaged products found</div>}
          </Card>
          <div className="btn-row" style={{ marginTop: 4 }}>
            <button className="btn" onClick={() => openCustomFoodEditor(undefined, (f) => open(f))}>
              Create a food
            </button>
            {!props.onPick && (
              <button className="btn" onClick={() => openEatingOut(props.date, meal)}>
                Other restaurants
              </button>
            )}
          </div>
        </>
      ) : (
        <Card>
          {tab === 'search' &&
            (suggestions.length ? (
              suggestions.map((u) => <FoodRow key={u.food.id} food={u.food} portion={u.lastPortion} onClick={() => open(u.food, u.lastPortion)} onQuick={() => quickLog(u.lastPortion)} />)
            ) : (
              <Empty title="Search for anything" sub="Suggestions for this meal appear here once you’ve logged a few foods." />
            ))}
          {tab === 'recent' &&
            (recents.length ? (
              recents.map((u) => <FoodRow key={u.food.id} food={u.food} portion={u.lastPortion} onClick={() => open(u.food, u.lastPortion)} onQuick={() => quickLog(u.lastPortion)} />)
            ) : (
              <Empty title="Nothing logged yet" />
            ))}
          {tab === 'frequent' &&
            (frequents.length ? (
              frequents.map((u) => (
                <FoodRow key={u.food.id} food={u.food} portion={u.lastPortion} onClick={() => open(u.food, u.lastPortion)} onQuick={() => quickLog(u.lastPortion)} />
              ))
            ) : (
              <Empty title="Nothing logged yet" />
            ))}
          {tab === 'favorites' &&
            (favFoods.length ? (
              favFoods.map((f) => <FoodRow key={f.id} food={f} portion={lastPortion.get(f.id)} onClick={() => open(f, lastPortion.get(f.id))} />)
            ) : (
              <Empty title="No favorites" sub="Tap the star on any food to pin it here." />
            ))}
          {tab === 'mine' && (
            <>
              {myFoods(s).map((f) => (
                <FoodRow key={f.id} food={f} onClick={() => open(f)} />
              ))}
              {!myFoods(s).length && <Empty title="No custom foods or recipes yet" />}
              <button className="btn block" style={{ marginTop: 8 }} onClick={() => openCustomFoodEditor(undefined, (f) => open(f))}>
                Create a food
              </button>
            </>
          )}
          {tab === 'meals' &&
            (s.savedMeals.length ? (
              s.savedMeals.map((m) => {
                const n = totalOf(m.items)
                return (
                  <Row
                    key={m.id}
                    title={m.name}
                    sub={`${m.items.length} items · ${fmt(n.protein)}p ${fmt(n.carbs)}c ${fmt(n.fat)}f`}
                    right={
                      <button
                        className="btn primary"
                        style={{ minHeight: 34, padding: '0 12px' }}
                        onClick={() => {
                          if (props.onPick) m.items.forEach((p) => props.onPick!(p, meal))
                          else logPortions(props.date, meal, m.items)
                          toast(`Logged ${m.name}`)
                          closeSheet()
                        }}
                      >
                        {fmt(n.kcal)} · Log
                      </button>
                    }
                  />
                )
              })
            ) : (
              <Empty title="No saved meals" sub="On the diary, tap a meal’s ⋯ menu to save it as a one-tap meal." />
            ))}
        </Card>
      )}
    </SheetPage>
  )
}

export function QuickAdd(props: { onDone: (p: Portion) => void; title?: string }) {
  const [name, setName] = useState('')
  const [n, setN] = useState<Nutrients>({})
  const set = (k: keyof Nutrients) => (v: number | undefined) => setN((x) => ({ ...x, [k]: v }))
  const derived = (n.protein ?? 0) * 4 + (n.carbs ?? 0) * 4 + (n.fat ?? 0) * 9
  const kcal = n.kcal ?? (derived || undefined)
  return (
    <SheetPage
      title={props.title ?? 'Quick add'}
      footer={
        <button
          className="btn primary block"
          disabled={!kcal}
          onClick={() => {
            props.onDone(quickPortion(name, { ...n, kcal }))
            closeSheet()
          }}
        >
          Add
        </button>
      }
    >
      <TextField label="Name (optional)" value={name} onChange={setName} placeholder="e.g. Office birthday cake" />
      <NumberField label="Calories" value={n.kcal} onChange={set('kcal')} suffix="kcal" placeholder={derived ? String(Math.round(derived)) : ''} autoFocus />
      <div className="grid3">
        <NumberField label="Protein" value={n.protein} onChange={set('protein')} suffix="g" />
        <NumberField label="Carbs" value={n.carbs} onChange={set('carbs')} suffix="g" />
        <NumberField label="Fat" value={n.fat} onChange={set('fat')} suffix="g" />
      </div>
      <div className="grid3">
        <NumberField label="Caffeine" value={n.caffeine} onChange={set('caffeine')} suffix="mg" />
        <NumberField label="Alcohol" value={n.alcohol} onChange={set('alcohol')} suffix="g" />
        <NumberField label="Fiber" value={n.fiber} onChange={set('fiber')} suffix="g" />
      </div>
      {!n.kcal && derived > 0 && <div className="muted small">Calories will be worked out from your macros: {Math.round(derived)} kcal.</div>}
    </SheetPage>
  )
}
