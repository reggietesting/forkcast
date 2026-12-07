import { useState } from 'react'
import type { Food, NutrientKey, Nutrients } from '../../types'
import { SheetPage, NumberField, TextField, Toggle, Card, confirmAction } from '../../ui/kit'
import { openSheet, closeSheet, toast } from '../../ui/nav'
import { NUTRIENT_BY_KEY, fmt } from '../../nutrients'
import { saveCustomFood } from '../../actions'
import { setState, useStore } from '../../store'
import { newCustomFood } from '../../food/library'

const MORE_KEYS: NutrientKey[] = ['fiber', 'sugar', 'satFat', 'sodium', 'cholesterol', 'potassium', 'calcium', 'iron', 'vitC', 'vitD', 'vitA', 'magnesium', 'caffeine', 'alcohol']

export type EditorOptions = { notice?: string; missing?: string[] }

export function openFoodEditor(initial: Food | undefined, onSave?: (f: Food) => void, opts?: EditorOptions) {
  openSheet(<CustomFoodEditor initial={initial} onSave={onSave} opts={opts} />)
}

function startValues(initial: Food | undefined) {
  const serving = initial?.servings[0]
  const known = initial ? initial.gramsKnown : true
  const factor = (serving?.grams ?? 100) / 100
  const perServing: Nutrients = {}
  for (const k in initial?.per100 ?? {}) {
    const key = k as NutrientKey
    const v = initial!.per100[key]
    if (v != null && Number.isFinite(v)) perServing[key] = v * factor
  }
  return {
    name: initial?.name ?? '',
    brand: initial?.brand ?? '',
    barcode: initial?.barcode ?? '',
    desc: serving?.label ?? '',
    grams: known ? serving?.grams : undefined,
    unknown: !known,
    perServing,
  }
}

function CustomFoodEditor(props: { initial?: Food; onSave?: (f: Food) => void; opts?: EditorOptions }) {
  const [start] = useState(() => startValues(props.initial))
  const [name, setName] = useState(start.name)
  const [brand, setBrand] = useState(start.brand)
  const [barcode, setBarcode] = useState(start.barcode)
  const [desc, setDesc] = useState(start.desc)
  const [grams, setGrams] = useState<number | undefined>(start.grams)
  const [unknown, setUnknown] = useState(start.unknown)
  const [n, setN] = useState<Nutrients>(start.perServing)
  const [more, setMore] = useState(() => MORE_KEYS.some((k) => start.perServing[k] != null))
  const customFoods = useStore((s) => s.customFoods)
  const existing = !!props.initial && customFoods.some((f) => f.id === props.initial!.id)

  const set = (k: NutrientKey) => (v: number | undefined) => setN((x) => ({ ...x, [k]: v }))
  const derived = (n.protein ?? 0) * 4 + (n.carbs ?? 0) * 4 + (n.fat ?? 0) * 9
  const kcal = n.kcal ?? (derived > 0 ? Math.round(derived) : undefined)
  const weight = unknown ? 100 : grams

  const problem = !name.trim()
    ? 'Add a name to save.'
    : kcal == null
      ? 'Add the calories (or the macros) to save.'
      : !unknown && !(grams && grams > 0)
        ? 'Add the serving weight, or turn on “I don’t know the weight”.'
        : ''

  const save = () => {
    if (problem || !weight) return
    const per100: Nutrients = {}
    const all: Nutrients = { ...n, kcal }
    for (const k in all) {
      const key = k as NutrientKey
      const v = all[key]
      if (v != null && Number.isFinite(v)) per100[key] = (v * 100) / weight
    }
    const initialId = props.initial?.id
    const food: Food = {
      id: initialId && initialId.startsWith('c:') ? initialId : newCustomFood().id,
      name: name.trim(),
      brand: brand.trim() || undefined,
      source: 'custom',
      per100,
      servings: [{ label: desc.trim() || '1 serving', grams: weight }],
      gramsKnown: !unknown,
      barcode: barcode.replace(/\D/g, '') || undefined,
    }
    saveCustomFood(food)
    toast('Saved')
    closeSheet()
    props.onSave?.(food)
  }

  const remove = () => {
    const id = props.initial?.id
    if (!id || !confirmAction(`Delete “${props.initial!.name || 'this food'}”? Diary entries that already use it stay as they are.`)) return
    setState((s) => {
      s.customFoods = s.customFoods.filter((f) => f.id !== id)
      s.favorites = s.favorites.filter((f) => f !== id)
    })
    toast('Deleted')
    closeSheet()
  }

  const per100Kcal = kcal != null && grams && grams > 0 && !unknown ? (kcal * 100) / grams : undefined
  const missing = props.opts?.missing ?? []

  return (
    <SheetPage
      title={existing ? 'Edit food' : 'New food'}
      footer={
        <>
          {problem && <div className="muted small scan-problem">{problem}</div>}
          <div className="btn-row">
            {existing && (
              <button className="btn danger" onClick={remove}>
                Delete
              </button>
            )}
            <button className="btn primary" disabled={!!problem} onClick={save}>
              Save
            </button>
          </div>
        </>
      }
    >
      {props.opts?.notice && (
        <div className="notice">
          {props.opts.notice}
          {missing.length > 0 && <div className="small scan-missing">Couldn’t find: {missing.join(', ')}.</div>}
        </div>
      )}
      <Card
        title={
          <span>
            <span className="idx">01</span>Food
          </span>
        }
      >
        <TextField label="Name" value={name} onChange={setName} placeholder="e.g. Peanut butter protein bar" />
        <TextField label="Brand (optional)" value={brand} onChange={setBrand} />
        <label className="field scan-digits">
          <span className="field-label">Barcode (optional)</span>
          <span className="field-input">
            <input inputMode="numeric" autoComplete="off" value={barcode} placeholder="Digits under the bars" onChange={(e) => setBarcode(e.target.value.replace(/\D/g, '').slice(0, 14))} />
          </span>
        </label>
      </Card>

      <Card
        title={
          <span>
            <span className="idx">02</span>Serving
          </span>
        }
      >
        <TextField label="Serving description" value={desc} onChange={setDesc} placeholder="e.g. 1 bar, 2/3 cup, 1 slice" />
        {!unknown && <NumberField label="Serving weight" value={grams} onChange={setGrams} suffix="g" placeholder="e.g. 40" />}
        <Toggle
          label="I don’t know the weight"
          sub={unknown ? 'You’ll log it by servings only.' : 'Drinks: 1 ml counts as about 1 g.'}
          value={unknown}
          onChange={setUnknown}
        />
      </Card>

      <Card
        className="hero"
        title={
          <span>
            <span className="idx">03</span>Nutrition per serving
          </span>
        }
      >
        <div className="scan-kcal">
          <NumberField label="Calories" value={n.kcal} onChange={set('kcal')} suffix="kcal" placeholder={derived > 0 ? String(Math.round(derived)) : ''} />
        </div>
        <div className="grid3 scan-macros">
          <NumberField label="Protein" value={n.protein} onChange={set('protein')} suffix="g" />
          <NumberField label="Carbs" value={n.carbs} onChange={set('carbs')} suffix="g" />
          <NumberField label="Fat" value={n.fat} onChange={set('fat')} suffix="g" />
        </div>
        {n.kcal == null && derived > 0 && <div className="muted small scan-hint-line">Calories will be worked out from the macros: {Math.round(derived)} kcal.</div>}
        <button className="link scan-more-toggle" onClick={() => setMore(!more)}>
          {more ? 'Hide extra nutrients' : 'More nutrients'}
        </button>
        {more && (
          <div className="grid2">
            {MORE_KEYS.map((k) => (
              <NumberField key={k} label={NUTRIENT_BY_KEY[k].label} value={n[k]} onChange={set(k)} suffix={NUTRIENT_BY_KEY[k].unit} />
            ))}
          </div>
        )}
      </Card>

      {per100Kcal != null && (
        <div className="muted small scan-per100">
          That’s {fmt(per100Kcal)} kcal per 100 g
          {n.protein != null ? ` · ${fmt((n.protein * 100) / grams!, 1)} g protein` : ''}.
        </div>
      )}
    </SheetPage>
  )
}
