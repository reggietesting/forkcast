import './plan.css'
import { useMemo, useState } from 'react'
import type { Meal, PlanItem, Portion } from '../../types'
import { setState, uid, useAppState } from '../../store'
import { addDays, formatDay, fromKey, today } from '../../dates'
import { targetFor } from '../../calc'
import { describePortion, fmt, portionNutrients, totalOf } from '../../nutrients'
import { Card, Empty, Row, Segmented, confirmAction } from '../../ui/kit'
import { openSheet, toast } from '../../ui/nav'
import { openActions } from '../../ui/actionsheet'
import { IconPlus } from '../../ui/icons'
import { logPortion, logPortions } from '../../actions'
import { openAddFood } from '../../screens/AddFood'
import { MEALS, MacroDots } from '../../screens/FoodDetail'
import { MacroBars, PortionSheet, toPortion } from './common'
import { Groceries } from './groceries'
import { RecipesView } from './recipes'

type View = 'plan' | 'grocery' | 'recipes'

let lastView: View = 'plan'
let lastDay = ''

export default function PlanTab() {
  const [view, setView] = useState<View>(lastView)
  const change = (v: View) => {
    lastView = v
    setView(v)
  }
  return (
    <div className="screen">
      <div className="screen-title">
        <h1>Plan</h1>
      </div>
      <div className="plan-seg">
        <Segmented
          value={view}
          options={[
            { value: 'plan', label: 'Meal plan' },
            { value: 'grocery', label: 'Groceries' },
            { value: 'recipes', label: 'Recipes' },
          ]}
          onChange={change}
        />
      </div>
      {view === 'plan' && <MealPlan />}
      {view === 'grocery' && <Groceries />}
      {view === 'recipes' && <RecipesView />}
    </div>
  )
}

function mealLabel(m: Meal) {
  return MEALS.find((x) => x.value === m)!.label
}

function updatePlan(date: string, fn: (list: PlanItem[]) => PlanItem[]) {
  setState((s) => {
    const next = fn(s.plan[date] ?? [])
    if (next.length) s.plan[date] = next
    else delete s.plan[date]
  })
}

export function addToPlan(date: string, meal: Meal, portions: Portion[]) {
  updatePlan(date, (list) => [...list, ...portions.map((p) => ({ ...toPortion(p), id: uid(), meal }))])
}

function MealPlan() {
  const s = useAppState()
  const t0 = today()
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(t0, i)), [t0])
  const [date, setDateRaw] = useState(days.includes(lastDay) ? lastDay : days[0])
  const setDate = (d: string) => {
    lastDay = d
    setDateRaw(d)
  }
  const items = useMemo(() => s.plan[date] ?? [], [s, date])
  const target = useMemo(() => targetFor(s, date), [s, date])
  const total = useMemo(() => totalOf(items), [items])

  const itemMenu = (item: PlanItem) =>
    openActions(item.food.name, [
      {
        label: `Log it now to ${mealLabel(item.meal)}`,
        run: () => {
          logPortion(date, item.meal, toPortion(item))
          updatePlan(date, (list) => list.filter((x) => x.id !== item.id))
          toast(`Logged ${item.food.name}`)
        },
      },
      {
        label: 'Edit amount',
        run: () =>
          openSheet(
            <PortionSheet
              title="Edit amount"
              initial={toPortion(item)}
              onSave={(p) => updatePlan(date, (list) => list.map((x) => (x.id === item.id ? { ...x, ...toPortion(p) } : x)))}
            />,
          ),
      },
      {
        label: 'Move to another meal',
        run: () =>
          openActions(
            'Move to',
            MEALS.filter((m) => m.value !== item.meal).map((m) => ({
              label: m.label,
              run: () => updatePlan(date, (list) => list.map((x) => (x.id === item.id ? { ...x, meal: m.value } : x))),
            })),
          ),
      },
      { label: 'Remove', danger: true, run: () => updatePlan(date, (list) => list.filter((x) => x.id !== item.id)) },
    ])

  const logDay = () => {
    if (!items.length) return
    for (const m of MEALS) {
      const list = items.filter((i) => i.meal === m.value).map(toPortion)
      if (list.length) logPortions(date, m.value, list)
    }
    updatePlan(date, () => [])
    toast(`Logged ${items.length} ${items.length === 1 ? 'item' : 'items'} · ${formatDay(date)}`)
  }

  const copyTo = () => {
    if (!items.length) return
    openActions(
      'Copy this plan to',
      days
        .filter((d) => d !== date)
        .map((d) => ({
          label: `${formatDay(d)}${s.plan[d]?.length ? ` (adds to ${s.plan[d].length} planned)` : ''}`,
          run: () => {
            updatePlan(d, (list) => [...list, ...items.map((i) => ({ ...i, id: uid() }))])
            toast(`Copied to ${formatDay(d)}`)
          },
        })),
    )
  }

  const addSavedMeal = () => {
    if (!s.savedMeals.length) {
      toast('No saved meals yet. Save one from a diary meal’s ⋯ menu.')
      return
    }
    openActions(
      'Add a saved meal',
      s.savedMeals.map((m, i) => ({
        label: `${m.name} · ${fmt(totalOf(m.items).kcal)} kcal${s.savedMeals.findIndex((x) => x.name === m.name) !== i ? ` (${i + 1})` : ''}`,
        run: () =>
          openActions(
            `Add “${m.name}” to`,
            MEALS.map((meal) => ({
              label: meal.label,
              run: () => {
                addToPlan(date, meal.value, m.items)
                toast(`Added ${m.name} to ${meal.label.toLowerCase()}`)
              },
            })),
          ),
      })),
    )
  }

  const clearDay = () => {
    if (!items.length) return
    if (confirmAction(`Clear everything planned for ${formatDay(date)}?`)) {
      updatePlan(date, () => [])
      toast('Plan cleared')
    }
  }

  const remaining = target.kcal - (total.kcal ?? 0)

  return (
    <>
      <div className="chips plan-days">
        {days.map((d, i) => {
          const list = s.plan[d] ?? []
          const kcal = totalOf(list).kcal ?? 0
          const dt = fromKey(d)
          return (
            <button key={d} className={`plan-day ${d === date ? 'on' : ''}`} onClick={() => setDate(d)}>
              <span className="plan-day-name">{i === 0 ? 'Today' : dt.toLocaleDateString(undefined, { weekday: 'short' })}</span>
              <span className="plan-day-num">{dt.getDate()}</span>
              <span className="plan-day-kcal">{list.length ? fmt(kcal) : '·'}</span>
            </button>
          )
        })}
      </div>

      <div className="plan-day-title">
        <h2>{formatDay(date)}</h2>
        <span className="plan-caps">
          {items.length ? `${items.length} planned · ${fmt(total.kcal)} kcal` : 'Nothing planned yet'}
        </span>
      </div>

      {MEALS.map((m, mi) => {
        const list = items.filter((i) => i.meal === m.value)
        const n = totalOf(list)
        return (
          <Card
            key={m.value}
            title={
              <span>
                <span className="idx">0{mi + 1}</span>
                {m.label}
                <span className="plan-title-meta">{list.length ? fmt(n.kcal) : ''}</span>
              </span>
            }
            right={
              <button
                className="add-btn"
                onClick={() =>
                  openAddFood(
                    date,
                    m.value,
                    (p, meal) => {
                      addToPlan(date, meal, [p])
                      toast(`Planned ${p.food.name}`)
                    },
                    'Add to plan',
                  )
                }
              >
                <IconPlus /> Add
              </button>
            }
          >
            {list.map((item) => {
              const pn = portionNutrients(item)
              return (
                <Row
                  key={item.id}
                  onClick={() => itemMenu(item)}
                  title={item.food.name}
                  sub={
                    <>
                      {describePortion(item)} · <MacroDots n={pn} />
                    </>
                  }
                  right={<span className="plan-kcal">{fmt(pn.kcal)}</span>}
                />
              )
            })}
            {!list.length && <div className="muted small">Nothing planned</div>}
          </Card>
        )
      })}

      <Card
        className="hero"
        title="Planned totals"
        right={
          <span className={`pill ${remaining < 0 ? 'bad' : items.length ? 'good' : ''}`}>
            {remaining < 0 ? `${fmt(-remaining)} over` : `${fmt(remaining)} left`}
          </span>
        }
      >
        <MacroBars n={total} target={target} />
        {target.notes.length > 0 && (
          <div className="plan-notes">
            {target.notes.map((n) => (
              <span key={n} className="pill accent">
                {n}
              </span>
            ))}
          </div>
        )}
      </Card>

      {!items.length && (
        <Empty
          title="Plan your day ahead"
          sub="Add foods to each meal, then log the whole day with one tap when you’ve eaten it."
          action={
            <button className="btn" onClick={addSavedMeal}>
              Add a saved meal
            </button>
          }
        />
      )}

      {items.length > 0 && (
        <>
          <button className="btn primary block" onClick={logDay}>
            Log whole day to diary
          </button>
          <div className="btn-row plan-actions">
            <button className="btn" onClick={copyTo}>
              Copy plan to…
            </button>
            <button className="btn" onClick={addSavedMeal}>
              Add a saved meal
            </button>
          </div>
          <button className="btn danger block plan-actions" onClick={clearDay}>
            Clear day
          </button>
        </>
      )}
    </>
  )
}
