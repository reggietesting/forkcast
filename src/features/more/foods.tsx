import { useMemo, useState } from 'react'
import type { AppState, Food, Meal } from '../../types'
import { setState, useAppState } from '../../store'
import { logPortions, toggleFavorite } from '../../actions'
import { today } from '../../dates'
import { describePortion, fmt, portionNutrients, totalOf } from '../../nutrients'
import { recipeToFood } from '../../food/library'
import { Card, Empty, Row, Segmented, SheetPage, TextField, confirmAction } from '../../ui/kit'
import { closeSheet, openSheet, toast } from '../../ui/nav'
import { openActions } from '../../ui/actionsheet'
import { IconChevronRight, IconStar } from '../../ui/icons'
import { MEALS } from '../../screens/FoodDetail'
import { openFood } from '../../screens/AddFood'
import { openCustomFoodEditor } from '../scan/scan'

export function mealByClock(): Meal {
  const d = new Date()
  const mins = d.getHours() * 60 + d.getMinutes()
  if (mins < 630) return 'breakfast'
  if (mins < 900) return 'lunch'
  if (mins < 1260) return 'dinner'
  return 'snacks'
}

function firstServingKcal(f: Food): string {
  const sv = f.servings[0]
  const grams = sv?.grams ?? 100
  const kcal = ((f.per100.kcal ?? 0) * grams) / 100
  const label = sv ? sv.label.replace(/^1\s+/, '') : '100 g'
  return `${fmt(kcal)} kcal per ${label}`
}

function resolveFavorites(s: AppState): { id: string; food?: Food }[] {
  const map = new Map<string, Food>()
  for (const f of s.customFoods) map.set(f.id, f)
  for (const r of s.recipes) {
    const f = recipeToFood(r)
    map.set(f.id, f)
  }
  for (let i = s.diary.length - 1; i >= 0; i--) {
    const f = s.diary[i].food
    if (!map.has(f.id)) map.set(f.id, f)
  }
  for (const m of s.savedMeals) for (const p of m.items) if (!map.has(p.food.id)) map.set(p.food.id, p.food)
  for (const items of Object.values(s.plan)) for (const p of items) if (!map.has(p.food.id)) map.set(p.food.id, p.food)
  return s.favorites.map((id) => ({ id, food: map.get(id) }))
}

export function openMyFoods() {
  openSheet(<MyFoods />)
}

export function myFoodsSummary(s: AppState): string {
  const parts = [`${s.customFoods.length} food${s.customFoods.length === 1 ? '' : 's'}`, `${s.savedMeals.length} meal${s.savedMeals.length === 1 ? '' : 's'}`]
  if (s.favorites.length) parts.push(`${s.favorites.length} favorite${s.favorites.length === 1 ? '' : 's'}`)
  return parts.join(' · ')
}

function MyFoods() {
  const s = useAppState()
  const favorites = useMemo(() => resolveFavorites(s), [s])
  const foods = useMemo(() => [...s.customFoods].sort((a, b) => a.name.localeCompare(b.name)), [s.customFoods])

  return (
    <SheetPage title="My foods & meals">
      <Card
        title={
          <span>
            <span className="idx">01</span>
            Custom foods
          </span>
        }
        right={
          <button className="add-btn" onClick={() => openCustomFoodEditor(undefined)}>
            + Create
          </button>
        }
      >
        {foods.map((f) => (
          <Row
            key={f.id}
            onClick={() => openCustomFoodEditor(f)}
            title={f.name || 'Untitled food'}
            sub={[f.brand, firstServingKcal(f)].filter(Boolean).join(' · ')}
            right={
              <span className="muted mo-chev">
                <IconChevronRight />
              </span>
            }
          />
        ))}
        {!foods.length && (
          <Empty
            title="No custom foods yet"
            sub="Add foods that aren’t in the database, like a family recipe or a local bakery item."
            action={
              <button className="btn" onClick={() => openCustomFoodEditor(undefined)}>
                Create a food
              </button>
            }
          />
        )}
      </Card>

      <Card title={
          <span>
            <span className="idx">02</span>
            Saved meals
          </span>
        }>
        {s.savedMeals.map((m) => {
          const n = totalOf(m.items)
          return (
            <Row
              key={m.id}
              onClick={() => openSheet(<SavedMealSheet id={m.id} />)}
              title={m.name || 'Untitled meal'}
              sub={`${m.items.length} item${m.items.length === 1 ? '' : 's'} · ${fmt(n.protein)} g protein`}
              right={
                <span className="num mo-val">
                  {fmt(n.kcal)}
                  <span className="mo-unit">kcal</span>
                </span>
              }
            />
          )
        })}
        {!s.savedMeals.length && <Empty title="No saved meals" sub="On the Today screen, tap ⋯ next to a meal and choose “Save as a one-tap meal”." />}
      </Card>

      <Card title={
          <span>
            <span className="idx">03</span>
            Favorites
          </span>
        }>
        {favorites.map(({ id, food }) => (
          <div key={id} className="row mo-fav">
            <div className={`row-main ${food ? 'tappable' : 'mo-gone'}`} onClick={() => food && openFood(food, today(), mealByClock())}>
              <div className="row-title">{food?.name ?? 'Food no longer available'}</div>
              <div className="row-sub">{food ? [food.brand, firstServingKcal(food)].filter(Boolean).join(' · ') : 'Remove it from your favorites'}</div>
            </div>
            <button className="icon-btn mo-star" aria-label="Remove from favorites" onClick={() => toggleFavorite(id)}>
              <IconStar filled />
            </button>
          </div>
        ))}
        {!favorites.length && <Empty title="No favorites" sub="Tap the star on any food to keep it handy here and in the Favorites tab when adding food." />}
      </Card>
    </SheetPage>
  )
}

function SavedMealSheet(props: { id: string }) {
  const s = useAppState()
  const meal = s.savedMeals.find((m) => m.id === props.id)
  const [target, setTarget] = useState<Meal>(mealByClock())
  if (!meal) {
    return (
      <SheetPage title="Saved meal">
        <Empty title="This meal was deleted" />
      </SheetPage>
    )
  }
  const n = totalOf(meal.items)
  const update = (fn: (m: AppState['savedMeals'][number]) => void) =>
    setState((st) => {
      const m = st.savedMeals.find((x) => x.id === props.id)
      if (m) fn(m)
    })

  return (
    <SheetPage
      title={meal.name || 'Saved meal'}
      footer={
        <>
          <Segmented value={target} options={MEALS} onChange={setTarget} />
          <button
            className="btn primary block mo-gap-sm"
            disabled={!meal.items.length}
            onClick={() => {
              logPortions(today(), target, meal.items)
              toast(`Logged ${meal.name || 'meal'} to ${MEALS.find((m) => m.value === target)?.label.toLowerCase()}`)
              closeSheet()
            }}
          >
            Log to today · {fmt(n.kcal)} kcal
          </button>
        </>
      }
    >
      <TextField label="Name" value={meal.name} onChange={(v) => update((m) => void (m.name = v))} />
      <div className="stat-grid mo-gap-sm mo-meal-stats">
        <div className="stat">
          <div className="stat-val">{fmt(n.protein)} g</div>
          <div className="stat-lbl">Protein</div>
        </div>
        <div className="stat">
          <div className="stat-val">{fmt(n.carbs)} g</div>
          <div className="stat-lbl">Carbs</div>
        </div>
        <div className="stat">
          <div className="stat-val">{fmt(n.fat)} g</div>
          <div className="stat-lbl">Fat</div>
        </div>
      </div>
      <div className="section-label">Items</div>
      <Card>
        {meal.items.map((p, i) => (
          <Row
            key={`${p.food.id}-${i}`}
            title={p.food.name}
            sub={describePortion(p)}
            right={<span className="num mo-val">{fmt(portionNutrients(p).kcal)}</span>}
            onClick={() =>
              openActions(p.food.name, [
                {
                  label: 'Remove from this meal',
                  danger: true,
                  run: () => update((m) => void m.items.splice(i, 1)),
                },
              ])
            }
          />
        ))}
        {!meal.items.length && <div className="muted small">This meal is empty.</div>}
      </Card>
      <button
        className="btn danger block"
        onClick={() => {
          if (!confirmAction(`Delete “${meal.name || 'this meal'}”?`)) return
          setState((st) => {
            st.savedMeals = st.savedMeals.filter((m) => m.id !== props.id)
          })
          toast('Meal deleted')
          closeSheet()
        }}
      >
        Delete meal
      </button>
    </SheetPage>
  )
}
