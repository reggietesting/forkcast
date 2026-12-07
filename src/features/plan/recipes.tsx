import { useEffect, useMemo, useRef, useState } from 'react'
import type { Food, Portion, Recipe } from '../../types'
import { setState, uid, useAppState } from '../../store'
import { today } from '../../dates'
import { describePortion, fmt, portionNutrients, totalOf } from '../../nutrients'
import { Card, Empty, NumberField, Row, SheetPage, TextField, confirmAction } from '../../ui/kit'
import { closeSheet, openSheet, toast } from '../../ui/nav'
import { openActions } from '../../ui/actionsheet'
import { IconPlus } from '../../ui/icons'
import { recipeToFood } from '../../food/library'
import { searchLocal } from '../../food/local'
import { AddFood, openAddFood, openFood } from '../../screens/AddFood'
import { MacroDots, NutritionTable } from '../../screens/FoodDetail'
import { PortionSheet, mealForNow, toPortion } from './common'
import { parseIngredients, pickBest, resolveAmount, searchQueries, type ParsedIngredient } from './ingredients'

export function openRecipeEditor(recipe?: Recipe) {
  openSheet(<RecipeEditor initial={recipe} />)
}

function logServing(r: Recipe) {
  openFood(recipeToFood(r), today(), mealForNow())
}

function perServing(r: Recipe) {
  const food = recipeToFood(r)
  return { food, n: portionNutrients({ food, grams: food.servings[0].grams }) }
}

export function RecipesView() {
  const s = useAppState()
  return (
    <>
      <button className="btn primary block plan-gap" onClick={() => openRecipeEditor()}>
        <IconPlus /> New recipe
      </button>
      {s.recipes.length ? (
        <Card className="plan-list">
          {s.recipes.map((r, i) => {
            const { n } = perServing(r)
            return (
              <Row
                key={r.id}
                onClick={() => openRecipeEditor(r)}
                title={
                  <>
                    <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                    {r.name || 'Untitled recipe'}
                  </>
                }
                sub={
                  <>
                    {r.servings} {r.servings === 1 ? 'serving' : 'servings'} · <MacroDots n={n} />
                  </>
                }
                right={
                  <div className="plan-row-right">
                    <span>
                      <span className="plan-kcal">{fmt(n.kcal)}</span>
                      <span className="plan-per"> /serving</span>
                    </span>
                    <button
                      className="btn primary plan-mini-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        logServing(r)
                      }}
                    >
                      Log
                    </button>
                  </div>
                }
              />
            )
          })}
        </Card>
      ) : (
        <Empty
          title="No recipes yet"
          sub="Add the ingredients once, and every serving is counted for you. Paste a recipe’s ingredient list to build it in seconds."
        />
      )}
    </>
  )
}

function blankRecipe(): Recipe {
  return { id: uid(), name: '', servings: 4, items: [], notes: '' }
}

function RecipeEditor(props: { initial?: Recipe }) {
  const [draft, setDraft] = useState<Recipe>(() => (props.initial ? structuredClone(props.initial) : blankRecipe()))
  const exists = useAppState().recipes.some((r) => r.id === draft.id)
  const patch = (p: Partial<Recipe>) => setDraft((d) => ({ ...d, ...p }))
  const rawGrams = draft.items.reduce((a, i) => a + i.grams, 0)
  const total = useMemo(() => totalOf(draft.items), [draft.items])
  const { food, n } = useMemo(() => perServing({ ...draft, servings: Math.max(1, draft.servings || 1) }), [draft])
  const servingGrams = food.servings[0].grams
  const valid = draft.name.trim().length > 0 && draft.items.length > 0

  const final = (): Recipe => ({
    ...draft,
    name: draft.name.trim(),
    servings: Math.max(1, Math.round((draft.servings || 1) * 100) / 100),
    cookedGrams: draft.cookedGrams && draft.cookedGrams > 0 ? draft.cookedGrams : undefined,
    notes: draft.notes?.trim() || undefined,
  })

  const save = () => {
    if (!valid) return null
    const r = final()
    setState((s) => {
      const i = s.recipes.findIndex((x) => x.id === r.id)
      if (i >= 0) s.recipes[i] = r
      else s.recipes.unshift(r)
    })
    return r
  }

  const ingredientMenu = (idx: number) => {
    const item = draft.items[idx]
    openActions(item.food.name, [
      {
        label: 'Edit amount',
        run: () =>
          openSheet(
            <PortionSheet
              title="Ingredient amount"
              initial={toPortion(item)}
              onSave={(p) => setDraft((d) => ({ ...d, items: d.items.map((x, i) => (i === idx ? p : x)) }))}
            />,
          ),
      },
      {
        label: 'Remove',
        danger: true,
        run: () => setDraft((d) => ({ ...d, items: d.items.filter((_, i) => i !== idx) })),
      },
    ])
  }

  return (
    <SheetPage
      title={exists ? 'Edit recipe' : 'New recipe'}
      footer={
        <div className="btn-row">
          <button
            className="btn"
            disabled={!valid}
            onClick={() => {
              const r = save()
              if (!r) return
              closeSheet()
              logServing(r)
            }}
          >
            Log a serving
          </button>
          <button
            className="btn primary"
            disabled={!valid}
            onClick={() => {
              if (save()) {
                toast('Recipe saved')
                closeSheet()
              }
            }}
          >
            Save
          </button>
        </div>
      }
    >
      <TextField label="Name" value={draft.name} onChange={(v) => patch({ name: v })} placeholder="e.g. Chicken chili" />
      <div className="grid2">
        <NumberField label="Servings" value={draft.servings || undefined} onChange={(v) => patch({ servings: v ?? 0 })} placeholder="4" />
        <NumberField
          label="Cooked weight"
          value={draft.cookedGrams}
          onChange={(v) => patch({ cookedGrams: v })}
          suffix="g"
          placeholder={rawGrams ? String(Math.round(rawGrams)) : 'optional'}
        />
      </div>
      <div className="notice">Weigh the finished pot for accuracy. Cooking changes the weight, so servings by weight are only right if you enter it.</div>

      <Card
        className="plan-list"
        title={
          <span>
            Ingredients <span className="plan-title-meta">{draft.items.length ? `${fmt(total.kcal)} kcal total` : ''}</span>
          </span>
        }
      >
        {draft.items.map((item, i) => {
          const pn = portionNutrients(item)
          return (
            <Row
              key={i}
              onClick={() => ingredientMenu(i)}
              title={
                <>
                  <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                  {item.food.name}
                </>
              }
              sub={describePortion(item)}
              right={<span className="plan-kcal">{fmt(pn.kcal)}</span>}
            />
          )
        })}
        {!draft.items.length && <div className="muted small plan-gap">Add each ingredient with the amount that goes into the whole pot.</div>}
        <div className="btn-row plan-gap-top">
          <button
            className="btn"
            onClick={() =>
              openAddFood(
                today(),
                'dinner',
                (p) => {
                  setDraft((d) => ({ ...d, items: [...d.items, toPortion(p)] }))
                  toast(`Added ${p.food.name}`)
                },
                'Add ingredient',
              )
            }
          >
            <IconPlus /> Add ingredient
          </button>
          <button
            className="btn"
            onClick={() => openSheet(<ImportSheet onAdd={(list) => setDraft((d) => ({ ...d, items: [...d.items, ...list] }))} />)}
          >
            Import from text
          </button>
        </div>
      </Card>

      {draft.items.length > 0 && (
        <Card className="hero" title="Per serving">
          <div className="plan-sum">
            <span className="big-num">{fmt(n.kcal)}</span>
            <span className="label-xs">kcal</span>
          </div>
          <div className="stat-grid plan-gap">
            <div className="stat">
              <div className="stat-val" style={{ color: 'var(--protein)' }}>
                {fmt(n.protein, 1)}
                <span className="plan-unit">g</span>
              </div>
              <div className="stat-lbl">Protein</div>
            </div>
            <div className="stat">
              <div className="stat-val" style={{ color: 'var(--carbs)' }}>
                {fmt(n.carbs, 1)}
                <span className="plan-unit">g</span>
              </div>
              <div className="stat-lbl">Carbs</div>
            </div>
            <div className="stat">
              <div className="stat-val" style={{ color: 'var(--fat)' }}>
                {fmt(n.fat, 1)}
                <span className="plan-unit">g</span>
              </div>
              <div className="stat-lbl">Fat</div>
            </div>
          </div>
          <div className="muted small plan-gap">
            One serving ≈ {fmt(servingGrams)} g of {fmt(draft.cookedGrams && draft.cookedGrams > 0 ? draft.cookedGrams : rawGrams)} g
            {draft.cookedGrams && draft.cookedGrams > 0 ? ' cooked' : ' (raw total)'}
          </div>
          <NutritionTable n={n} />
        </Card>
      )}

      <TextField label="Notes" value={draft.notes ?? ''} onChange={(v) => patch({ notes: v })} placeholder="Steps, tweaks, where it’s from…" multiline />

      {exists && (
        <button
          className="btn danger block plan-gap-top"
          onClick={() => {
            if (!confirmAction(`Delete “${draft.name || 'this recipe'}”? Entries you already logged stay in your diary.`)) return
            setState((s) => {
              s.recipes = s.recipes.filter((r) => r.id !== draft.id)
              s.favorites = s.favorites.filter((f) => f !== `r:${draft.id}`)
            })
            toast('Recipe deleted')
            closeSheet()
          }}
        >
          Delete recipe
        </button>
      )}
    </SheetPage>
  )
}

type ImportRow = { key: string; parsed: ParsedIngredient; status: 'loading' | 'ok' | 'none'; portion?: Portion }

async function matchLine(parsed: ParsedIngredient): Promise<Portion | undefined> {
  for (const q of searchQueries(parsed.name)) {
    const hits = await searchLocal(q, 20)
    if (!hits.length) continue
    const food: Food | undefined = pickBest(hits, parsed)
    if (!food) continue
    const r = resolveAmount(parsed, food.servings)
    return { food, grams: r.grams, servingLabel: r.servingLabel, qty: r.qty }
  }
  return undefined
}

function pickReplacement(onPick: (p: Portion) => void) {
  let done = false
  const id = openSheet(
    <AddFood
      date={today()}
      meal="dinner"
      pickLabel="Use this food"
      onPick={(p) => {
        if (done) return
        done = true
        onPick(toPortion(p))
        window.setTimeout(() => closeSheet(id), 0)
      }}
    />,
  )
}

function ImportSheet(props: { onAdd: (list: Portion[]) => void }) {
  const [text, setText] = useState('')
  const [rows, setRows] = useState<ImportRow[] | null>(null)
  const run = useRef(0)

  useEffect(
    () => () => {
      run.current += 1
    },
    [],
  )

  const read = async () => {
    const parsed = parseIngredients(text)
    if (!parsed.length) {
      toast('No ingredient lines found')
      return
    }
    const token = ++run.current
    const initial: ImportRow[] = parsed.map((p, i) => ({ key: `${i}-${p.line}`, parsed: p, status: 'loading' }))
    setRows(initial)
    for (const row of initial) {
      const portion = await matchLine(row.parsed)
      if (run.current !== token) return
      setRows((list) => list && list.map((x) => (x.key === row.key ? { ...x, portion, status: portion ? 'ok' : 'none' } : x)))
    }
  }

  const setRow = (key: string, patch: Partial<ImportRow>) => setRows((list) => list && list.map((x) => (x.key === key ? { ...x, ...patch } : x)))

  const rowMenu = (row: ImportRow) => {
    const replace = () => pickReplacement((p) => setRow(row.key, { portion: p, status: 'ok' }))
    openActions(row.parsed.line, [
      { label: row.portion ? 'Replace food' : 'Pick a food', run: replace },
      ...(row.portion
        ? [
            {
              label: 'Edit amount',
              run: () => openSheet(<PortionSheet title="Ingredient amount" initial={row.portion!} onSave={(p) => setRow(row.key, { portion: p })} />),
            },
          ]
        : []),
      { label: 'Remove line', danger: true, run: () => setRows((list) => list && list.filter((x) => x.key !== row.key)) },
    ])
  }

  const ready = (rows ?? []).filter((r) => r.portion).map((r) => r.portion!)
  const loading = (rows ?? []).some((r) => r.status === 'loading')
  const n = totalOf(ready)

  if (!rows)
    return (
      <SheetPage
        title="Import ingredients"
        footer={
          <button className="btn primary block" disabled={!text.trim()} onClick={read}>
            Read ingredients
          </button>
        }
      >
        <div className="notice">Paste a recipe’s ingredient list, one ingredient per line. Amounts like 2 cups, 200 g, 1 ½ tbsp or 3 large eggs work.</div>
        <label className="field">
          <span className="field-input">
            <textarea
              className="plan-textarea"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={'2 cups all-purpose flour\n200 g chicken breast\n1 tbsp olive oil\n3 large eggs\n1/2 tsp salt'}
              rows={10}
            />
          </span>
        </label>
      </SheetPage>
    )

  return (
    <SheetPage
      title="Check ingredients"
      right={
        <button
          className="link"
          onClick={() => {
            run.current += 1
            setRows(null)
          }}
        >
          Edit text
        </button>
      }
      footer={
        <button
          className="btn primary block"
          disabled={!ready.length || loading}
          onClick={() => {
            props.onAdd(ready)
            toast(`Added ${ready.length} ${ready.length === 1 ? 'ingredient' : 'ingredients'}`)
            closeSheet()
          }}
        >
          {loading ? 'Matching…' : `Add ${ready.length} ${ready.length === 1 ? 'ingredient' : 'ingredients'}`}
        </button>
      }
    >
      <div className="notice">Best guesses from the built-in food list. Tap a line to fix the food or amount.</div>
      <Card
        className="hero plan-list"
        title={
          <span>
            {rows.length} {rows.length === 1 ? 'line' : 'lines'}
          </span>
        }
        right={ready.length > 0 && <span className="plan-kcal">{fmt(n.kcal)} kcal</span>}
      >
        {rows.map((row, i) => {
          const pn = row.portion ? portionNutrients(row.portion) : undefined
          return (
            <Row
              key={row.key}
              onClick={() => rowMenu(row)}
              className={row.status === 'none' ? 'import-miss' : ''}
              title={
                <>
                  <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                  {row.status === 'loading' ? <span className="muted">Matching…</span> : row.portion ? row.portion.food.name : 'No match. Tap to pick a food'}
                </>
              }
              sub={
                <>
                  “{row.parsed.line}”{row.portion ? ` → ${describePortion(row.portion)}` : ''}
                </>
              }
              right={pn ? <span className="plan-kcal">{fmt(pn.kcal)}</span> : undefined}
            />
          )
        })}
        {!rows.length && <div className="muted small">All lines removed.</div>}
      </Card>
    </SheetPage>
  )
}
