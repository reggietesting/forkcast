import './plan.css'
import { useEffect, useMemo, useState } from 'react'
import type { Meal, Nutrients, Portion } from '../../types'
import { useAppState } from '../../store'
import { formatDay, today } from '../../dates'
import { dayIntake, targetFor } from '../../calc'
import { describePortion, fmt, totalOf } from '../../nutrients'
import { Card, Empty, Progress, Row, SheetPage } from '../../ui/kit'
import { openSheet, toast } from '../../ui/nav'
import { openActions } from '../../ui/actionsheet'
import { localFoodByName } from '../../food/local'
import { recipeToFood, usageStats } from '../../food/library'
import { logPortions } from '../../actions'
import { openFood } from '../../screens/AddFood'
import { MEALS, MacroDots } from '../../screens/FoodDetail'
import { mealForNow, scalePortion } from './common'

const CURATED: [string, string | null, number][] = [
  ['Chicken breast, grilled without sauce, skin not eaten', '1 medium breast', 1],
  ['Chicken thigh, baked, broiled, or roasted, skin not eaten, from raw', '1 medium thigh', 1],
  ['Turkey breast, low salt, prepackaged or deli, luncheon meat', '1 slice', 3],
  ['Fish, tuna, canned', '1 standard can', 1],
  ['Fish, salmon, baked or broiled', '1 small/regular fillet', 1],
  ['Shrimp, steamed or boiled', '1 small/medium shrimp', 10],
  ['Beef, ground, 95% lean meat / 5% fat, patty, cooked, broiled', '3 oz', 1],
  ['Egg, whole, boiled or poached', '1 egg', 2],
  ['Egg, white, cooked, no added fat', '1 egg white', 4],
  ['Yogurt, Greek, nonfat milk, plain', '1 6 oz container', 1],
  ['Yogurt, Greek, nonfat milk, fruit', '1 5.3 oz container', 1],
  ['Cheese, cottage, low fat', '1 cup', 0.5],
  ['Cheese, Mozzarella, part skim', '1 stick', 1],
  ['Cheese, Cheddar', '1 slice', 1],
  ['Beef jerky', null, 28],
  ['Nutritional powder mix, whey based, NFS', '1 scoop, NFS', 1],
  ['Edamame, cooked', '1 cup', 1],
  ['Hummus, plain', '1 tablespoon', 2],
  ['Tofu, firm, prepared with calcium sulfate and magnesium chloride (nigari)', '0.25 block', 1],
  ['Lentils, from dried, no added fat', '1 cup', 1],
  ['Beans, black, mature seeds, cooked, boiled, without salt', '1 cup', 1],
  ['Milk, fat free (skim)', '1 cup', 1],
  ['Apple, raw', '1 medium', 1],
  ['Banana, raw', '1 banana', 1],
  ['Orange, raw', '1 fruit', 1],
  ['Strawberries, raw', '1 cup', 1],
  ['Blueberries, raw', '1 cup', 1],
  ['Grapes, raw', '1 cup', 1],
  ['Carrots, raw', '1 baby carrot', 10],
  ['Broccoli, cooked, boiled, drained, without salt', '0.5 cup, chopped', 2],
  ['Cucumber, raw', '1 regular', 1],
  ['Peppers, sweet, red, raw', '1 regular', 1],
  ['Rice, white, cooked, no added fat', '1 cup, cooked', 1],
  ['Rice, brown, cooked, no added fat', '1 cup, cooked', 1],
  ['Oatmeal, regular or quick, made with water, no added fat', '1 cup, cooked', 1],
  ['Bread, whole wheat', '1 medium or regular slice', 2],
  ['Potato, baked, peel eaten', '1 medium', 1],
  ['Sweet potato, baked, no added fat', '1 medium', 1],
  ['Pasta, cooked', '1 cup, cooked', 1],
  ['Tortilla, whole wheat', '1 medium', 1],
  ['Almonds, unsalted', null, 28],
  ['Peanut butter', '1 tablespoon', 2],
  ['Popcorn, air-popped, no butter added', '1 cup, popped', 3],
  ['Rice cake', null, 18],
  ['Avocado, raw', '1 fruit', 0.5],
  ['Chocolate, dark, 70-85% cacao solids', '1 oz', 1],
]

let curatedCache: Promise<Portion[]> | null = null

function loadCurated(): Promise<Portion[]> {
  if (!curatedCache) {
    curatedCache = Promise.all(
      CURATED.map(async ([name, label, qty]) => {
        const food = await localFoodByName(name)
        if (!food) return null
        if (label == null) return { food, grams: qty, servingLabel: 'g', qty } as Portion
        const s = food.servings.find((x) => x.label === label) ?? food.servings[0]
        if (!s) return { food, grams: 100, servingLabel: 'g', qty: 100 } as Portion
        return { food, grams: s.grams * qty, servingLabel: s.label, qty } as Portion
      }),
    )
      .then((list) => list.filter((p): p is Portion => !!p))
      .catch(() => {
        curatedCache = null
        return []
      })
  }
  return curatedCache
}

type Kind = 'yours' | 'meal' | 'recipe' | 'idea'

type Candidate = { key: string; title: string; kind: Kind; portions: Portion[] }

type Option = { c: Candidate; m: number; n: Nutrients; score: number; why: string }

type Left = { kcal: number; protein: number; carbs: number; fat: number }

const KIND_LABEL: Record<Kind, string> = { yours: 'YOURS', meal: 'MEAL', recipe: 'RECIPE', idea: 'IDEA' }

function scoreOption(n: Nutrients, left: Left): { score: number; why: string } {
  const kcal = n.kcal ?? 0
  const p = n.protein ?? 0
  const c = n.carbs ?? 0
  const f = n.fat ?? 0
  const rp = Math.max(0, left.protein)
  const rc = Math.max(0, left.carbs)
  const rf = Math.max(0, left.fat)
  const proteinFirst = rp >= 25
  const wp = proteinFirst ? 2.5 : 1.2
  const useful = wp * Math.min(p, rp) * 4 + Math.min(c, rc) * 4 + Math.min(f, rf) * 9
  const over = 0.3 * Math.max(0, p - rp) * 4 + Math.max(0, c - rc) * 4 + Math.max(0, f - rf) * 9
  const base = Math.max(left.kcal, 150)
  let score = (useful - 1.5 * over) / base
  const fill = kcal / Math.max(left.kcal, 1)
  score += 0.6 * Math.min(fill, 1)
  if (kcal > left.kcal) score -= 0.4
  if (fill < 0.12) score -= 0.4
  if (kcal > 0) score += (proteinFirst ? 1.2 : 0.4) * Math.min(1, (p * 4) / kcal)
  const leaves = Math.round(left.kcal - kcal)
  const tail = leaves >= 0 ? `leaves ${fmt(leaves)} kcal` : `${fmt(-leaves)} kcal over`
  let lead: string
  if (proteinFirst || p >= 10) lead = `+${fmt(p)} g protein for ${fmt(kcal)} kcal`
  else if (c * 4 >= f * 9) lead = `+${fmt(c)} g carbs for ${fmt(kcal)} kcal`
  else lead = `+${fmt(f)} g fat for ${fmt(kcal)} kcal`
  return { score, why: `${lead} · ${tail}` }
}

export function openWhatFits(date: string) {
  openSheet(<WhatFits date={date} />)
}

function WhatFits(props: { date: string }) {
  const s = useAppState()
  const [curated, setCurated] = useState<Portion[]>([])
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let alive = true
    loadCurated().then((list) => {
      if (!alive) return
      setCurated(list)
      setLoaded(true)
    })
    return () => {
      alive = false
    }
  }, [])

  const target = useMemo(() => targetFor(s, props.date), [s, props.date])
  const intake = useMemo(() => dayIntake(s, props.date), [s, props.date])
  const left: Left = {
    kcal: Math.round(target.kcal - (intake.kcal ?? 0)),
    protein: target.protein - (intake.protein ?? 0),
    carbs: target.carbs - (intake.carbs ?? 0),
    fat: target.fat - (intake.fat ?? 0),
  }

  const options = useMemo(() => {
    if (left.kcal < 50) return []
    const cands: Candidate[] = []
    const seen = new Set<string>()
    const yours = usageStats(s)
      .sort((a, b) => b.count - a.count || b.last - a.last)
      .slice(0, 80)
    for (const u of yours) {
      if (u.lastPortion.grams <= 0) continue
      seen.add(u.food.id)
      cands.push({ key: `u:${u.food.id}`, title: u.food.name, kind: u.food.source === 'recipe' ? 'recipe' : 'yours', portions: [u.lastPortion] })
    }
    for (const m of s.savedMeals) if (m.items.length) cands.push({ key: `m:${m.id}`, title: m.name, kind: 'meal', portions: m.items })
    for (const r of s.recipes) {
      const food = recipeToFood(r)
      if (seen.has(food.id) || !r.items.length) continue
      seen.add(food.id)
      cands.push({ key: food.id, title: r.name, kind: 'recipe', portions: [{ food, grams: food.servings[0].grams, servingLabel: food.servings[0].label, qty: 1 }] })
    }
    for (const p of curated) {
      if (seen.has(p.food.id)) continue
      cands.push({ key: p.food.id, title: p.food.name, kind: 'idea', portions: [p] })
    }
    const best = new Map<string, Option>()
    for (const c of cands) {
      for (const m of [0.5, 1, 1.5, 2]) {
        const n = totalOf(c.portions.map((p) => scalePortion(p, m)))
        const kcal = n.kcal ?? 0
        if (kcal <= 0 || kcal > left.kcal + 40) continue
        const { score, why } = scoreOption(n, left)
        const bonus = (m === 1 ? 0.08 : 0) + (c.kind === 'yours' || c.kind === 'meal' || c.kind === 'recipe' ? 0.1 : 0)
        const cur = best.get(c.key)
        if (!cur || score + bonus > cur.score) best.set(c.key, { c, m, n, score: score + bonus, why })
      }
    }
    const sorted = [...best.values()].sort((a, b) => b.score - a.score)
    const out: Option[] = []
    const titles = new Set<string>()
    for (const o of sorted) {
      const t = o.c.title.toLowerCase()
      if (titles.has(t)) continue
      titles.add(t)
      out.push(o)
      if (out.length >= 12) break
    }
    return out
  }, [s, curated, left.kcal, left.protein, left.carbs, left.fat])

  const meal = mealForNow()
  const isToday = props.date === today()

  const pick = (o: Option) => {
    const portions = o.c.portions.map((p) => scalePortion(p, o.m))
    if (o.c.kind === 'meal') {
      const order = [meal, ...MEALS.map((x) => x.value).filter((v) => v !== meal)] as Meal[]
      openActions(
        `${o.c.title} · ${fmt(o.n.kcal)} kcal`,
        order.map((mv) => ({
          label: `Log to ${MEALS.find((x) => x.value === mv)!.label}`,
          run: () => {
            logPortions(props.date, mv, portions)
            toast(`Logged ${o.c.title}`)
          },
        })),
      )
      return
    }
    openFood(portions[0].food, props.date, meal, undefined, undefined, portions[0])
  }

  return (
    <SheetPage title={isToday ? 'What fits?' : `What fits · ${formatDay(props.date)}`}>
      <Card className="hero">
        <div className="fits-head">
          <div>
            <div className="fits-num" style={{ color: left.kcal < 0 ? 'var(--bad)' : undefined }}>
              {fmt(Math.abs(left.kcal))}
            </div>
            <div className="label-xs">{left.kcal < 0 ? 'kcal over' : 'kcal left'}</div>
          </div>
          <div className="fits-macros">
            <MacroLeft label="Protein" value={left.protein} max={target.protein} color="var(--protein)" />
            <MacroLeft label="Carbs" value={left.carbs} max={target.carbs} color="var(--carbs)" />
            <MacroLeft label="Fat" value={left.fat} max={target.fat} color="var(--fat)" />
          </div>
        </div>
        <div className="plan-caps fits-meta">
          Target {fmt(target.kcal)} · eaten {fmt(intake.kcal ?? 0)}
          {left.protein >= 25 && left.kcal >= 50 ? ' · protein first, since you still have a lot to go' : ''}
        </div>
      </Card>

      {left.kcal < 50 ? (
        <Card>
          <Empty
            title={left.kcal < 0 ? 'You’re past today’s target' : 'You’ve hit today’s target'}
            sub={
              left.kcal < 0
                ? 'No stress. One day over doesn’t undo your progress. If you’re still hungry, these add next to nothing:'
                : 'Nicely done. If you want something anyway, these add next to nothing:'
            }
          />
          <div className="fits-zero">
            {['Water or sparkling water', 'Black coffee', 'Plain tea or herbal tea', 'Diet soda', 'Sugar-free gum'].map((t) => (
              <span key={t} className="pill">
                {t}
              </span>
            ))}
          </div>
        </Card>
      ) : !loaded && !options.length ? (
        <div className="loading">Finding ideas…</div>
      ) : options.length ? (
        <Card className="plan-list" title="Ideas that fit" right={<span className="plan-caps">tap to log</span>}>
          {options.map((o, i) => (
            <Row
              key={o.c.key}
              onClick={() => pick(o)}
              title={
                <>
                  <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                  {o.c.title}
                  <span className="badge-src">{KIND_LABEL[o.c.kind]}</span>
                </>
              }
              sub={
                <>
                  <span className="fits-amount">
                    {o.c.kind === 'meal' ? `${o.m === 1 ? 'Whole meal' : `${o.m}× the meal`}` : describePortion(scalePortion(o.c.portions[0], o.m))}
                  </span>{' '}
                  · <MacroDots n={o.n} />
                  <div className="fits-why">{o.why}</div>
                </>
              }
              right={<span className="plan-kcal">{fmt(o.n.kcal)}</span>}
            />
          ))}
        </Card>
      ) : (
        <Card>
          <Empty title="Nothing fits neatly" sub="Only a little room is left. A piece of fruit, some veggies, or a zero-calorie drink are easy options." />
        </Card>
      )}
      <div className="muted small plan-foot-note">Ideas come from what you log most, your saved meals and recipes, plus a list of everyday foods.</div>
    </SheetPage>
  )
}

function MacroLeft(props: { label: string; value: number; max: number; color: string }) {
  const over = props.value < 0
  return (
    <div>
      <div className="macro-line">
        <span className="fits-macro-label">
          <i className="dot" style={{ background: props.color }} />
          {props.label}
        </span>
        <span className={`num ${over ? 'fits-over' : 'muted'}`}>{over ? `${fmt(-props.value)} g over` : `${fmt(props.value)} g left`}</span>
      </div>
      <Progress value={Math.max(0, props.value)} max={props.max} color={props.color} />
    </div>
  )
}
