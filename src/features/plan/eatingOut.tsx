import './plan.css'
import { useMemo, useState } from 'react'
import type { Meal, Nutrients } from '../../types'
import { fmt } from '../../nutrients'
import { Card, Chip, Empty, Row, Segmented, SheetPage } from '../../ui/kit'
import { closeSheet, openSheet, toast } from '../../ui/nav'
import { IconSearch } from '../../ui/icons'
import { logPortion } from '../../actions'
import { quickPortion } from '../../food/library'
import { MEALS } from '../../screens/FoodDetail'
import { Stepper } from './common'

type Est = [number, number, number, number, number?, number?]

type Dish = {
  name: string
  unit?: [string, string]
  sizes: [string, string, string]
  est: [Est, Est, Est]
  qty?: number
  step?: number
  tags?: string
}

const DISHES: Dish[] = [
  { name: 'Cheeseburger + fries', sizes: ['Small', 'Regular', 'Large'], est: [[750, 28, 80, 35], [1100, 40, 110, 55], [1450, 55, 140, 75]], tags: 'burger fast food combo' },
  { name: 'Burger, no fries', sizes: ['Small', 'Regular', 'Double'], est: [[500, 25, 40, 26], [750, 38, 50, 44], [1050, 55, 60, 64]], tags: 'cheeseburger hamburger' },
  { name: 'French fries', sizes: ['Small', 'Medium', 'Large'], est: [[230, 3, 30, 11], [370, 5, 48, 18], [490, 6, 64, 23]], tags: 'chips side' },
  { name: 'Pepperoni pizza', unit: ['slice', 'slices'], sizes: ['Thin', 'Regular', 'Large / NY'], est: [[220, 9, 24, 10], [300, 12, 33, 13], [420, 18, 45, 19]], qty: 2, tags: 'pizza slice' },
  { name: 'Burrito', sizes: ['Small', 'Regular', 'Large'], est: [[650, 30, 75, 24], [950, 45, 105, 38], [1250, 58, 140, 52]], tags: 'mexican chipotle' },
  { name: 'Burrito bowl', sizes: ['Light', 'Regular', 'Loaded'], est: [[500, 35, 50, 18], [700, 45, 70, 26], [950, 60, 95, 36]], tags: 'mexican chipotle bowl' },
  { name: 'Tacos', unit: ['taco', 'tacos'], sizes: ['Street', 'Regular', 'Loaded'], est: [[160, 9, 14, 7], [220, 11, 18, 11], [320, 14, 26, 17]], qty: 3, tags: 'mexican taco' },
  { name: 'Nachos', sizes: ['Small', 'Regular', 'Large'], est: [[600, 20, 55, 34], [1100, 38, 95, 64], [1600, 55, 140, 92]], tags: 'mexican chips cheese' },
  { name: 'Sushi roll', unit: ['roll', 'rolls'], sizes: ['Simple', 'California', 'Specialty'], est: [[200, 9, 36, 2], [280, 9, 38, 10], [480, 15, 55, 21]], qty: 2, tags: 'japanese maki' },
  { name: 'Poke bowl', sizes: ['Small', 'Regular', 'Large'], est: [[500, 28, 60, 15], [700, 38, 85, 22], [950, 50, 115, 30]], tags: 'hawaiian fish bowl' },
  { name: 'Ramen', sizes: ['Small', 'Regular', 'Large'], est: [[550, 22, 65, 22], [800, 30, 90, 34], [1100, 40, 120, 50]], tags: 'japanese noodle soup' },
  { name: 'Pho', sizes: ['Small', 'Regular', 'Large'], est: [[400, 25, 55, 8], [550, 32, 75, 12], [750, 42, 100, 18]], tags: 'vietnamese noodle soup' },
  { name: 'Pad thai', sizes: ['Small', 'Regular', 'Large'], est: [[650, 22, 85, 24], [950, 32, 120, 36], [1250, 42, 160, 46]], tags: 'thai noodles' },
  { name: 'Fried rice', sizes: ['Small', 'Regular', 'Large'], est: [[550, 15, 75, 20], [850, 24, 115, 32], [1150, 32, 155, 44]], tags: 'chinese takeout' },
  { name: 'Chicken curry with rice', sizes: ['Small', 'Regular', 'Large'], est: [[700, 32, 80, 26], [1000, 42, 115, 40], [1300, 55, 150, 52]], tags: 'indian tikka masala' },
  { name: 'Chicken caesar salad', sizes: ['Side', 'Regular', 'Large'], est: [[450, 30, 15, 30], [700, 45, 25, 46], [950, 60, 35, 62]], tags: 'salad' },
  { name: 'Pasta alfredo', sizes: ['Lunch', 'Regular', 'Large'], est: [[900, 25, 85, 50], [1300, 35, 120, 75], [1700, 45, 160, 98]], tags: 'italian fettuccine' },
  { name: 'Spaghetti bolognese', sizes: ['Lunch', 'Regular', 'Large'], est: [[650, 28, 85, 20], [900, 38, 115, 30], [1200, 50, 150, 42]], tags: 'italian pasta meat sauce' },
  { name: 'Fried chicken', unit: ['piece', 'pieces'], sizes: ['Wing / leg', 'Thigh', 'Breast'], est: [[200, 14, 7, 13], [330, 20, 11, 23], [450, 35, 15, 28]], qty: 2, tags: 'kfc bucket' },
  { name: 'Chicken sandwich', sizes: ['Small', 'Regular', 'Deluxe'], est: [[450, 24, 45, 19], [650, 32, 60, 30], [850, 40, 75, 42]], tags: 'fried chicken burger' },
  { name: 'Wings', unit: ['wing', 'wings'], sizes: ['Dry rub', 'Buffalo', 'Breaded / sweet'], est: [[80, 7, 0.5, 5.5], [100, 7, 1.5, 7.5], [140, 7, 8, 9]], qty: 6, tags: 'chicken wings bar' },
  { name: 'Sub sandwich', sizes: ['6-inch', 'Footlong', 'Footlong, loaded'], est: [[450, 25, 50, 16], [900, 50, 100, 32], [1200, 60, 105, 58]], tags: 'subway hoagie sandwich' },
  { name: 'Gyro / shawarma', sizes: ['Small', 'Regular', 'Large'], est: [[550, 28, 50, 26], [750, 38, 65, 37], [1000, 48, 85, 52]], tags: 'wrap greek kebab doner' },
  { name: 'Fish and chips', sizes: ['Small', 'Regular', 'Large'], est: [[800, 30, 80, 40], [1100, 40, 110, 56], [1450, 50, 145, 75]], tags: 'british fried fish' },
  { name: 'Steak dinner with sides', sizes: ['6 oz', '10 oz', '16 oz'], est: [[800, 50, 45, 45], [1200, 70, 65, 70], [1600, 90, 85, 98]], tags: 'steakhouse beef' },
  { name: 'Breakfast platter', sizes: ['Small', 'Regular', 'Large'], est: [[700, 30, 50, 42], [1000, 40, 75, 60], [1350, 55, 100, 80]], tags: 'eggs bacon hash browns toast diner' },
  { name: 'Pancake stack', sizes: ['2 pancakes', '3 pancakes', '5 pancakes'], est: [[450, 9, 75, 13], [700, 13, 115, 20], [1100, 21, 180, 32]], tags: 'breakfast syrup' },
  { name: 'Bagel with cream cheese', sizes: ['Small', 'Regular', 'Large'], est: [[350, 11, 52, 10], [450, 14, 62, 16], [600, 18, 78, 24]], tags: 'breakfast coffee shop' },
  { name: 'Latte', sizes: ['Small 12 oz', 'Medium 16 oz', 'Large 20 oz'], est: [[150, 10, 15, 6, 75], [190, 13, 19, 7, 150], [240, 16, 24, 9, 150]], tags: 'coffee cappuccino 2% milk starbucks' },
  { name: 'Iced blended coffee', sizes: ['Small', 'Medium', 'Large'], est: [[300, 4, 50, 10, 65], [400, 5, 65, 14, 95], [520, 6, 85, 18, 120]], tags: 'frappuccino frappe coffee whipped' },
  { name: 'Milkshake', sizes: ['Small', 'Medium', 'Large'], est: [[530, 12, 75, 20], [760, 17, 105, 30], [1050, 24, 145, 42]], tags: 'shake dessert' },
  { name: 'Ice cream', unit: ['scoop', 'scoops'], sizes: ['Small scoop', 'Regular scoop', 'Large scoop'], est: [[140, 2, 16, 7], [200, 3.5, 23, 11], [280, 5, 32, 15]], qty: 2, tags: 'dessert gelato' },
  { name: 'Donut', unit: ['donut', 'donuts'], sizes: ['Glazed', 'Frosted / filled', 'Specialty'], est: [[240, 3, 30, 12], [320, 4, 40, 16], [450, 5, 55, 23]], tags: 'doughnut dessert breakfast' },
  { name: 'Beer', unit: ['drink', 'drinks'], sizes: ['Light 12 oz', 'Regular 12 oz', 'Craft pint'], est: [[105, 1, 6, 0, 0, 11], [150, 1.6, 13, 0, 0, 14], [250, 2.5, 20, 0, 0, 22]], tags: 'alcohol bar drink ipa lager' },
  { name: 'Wine', unit: ['glass', 'glasses'], sizes: ['5 oz', '6 oz', '9 oz'], est: [[120, 0, 4, 0, 0, 14], [145, 0, 4.5, 0, 0, 17], [215, 0, 7, 0, 0, 26]], tags: 'alcohol red white rose drink' },
]

function toNutrients(e: Est, factor: number): Nutrients {
  const n: Nutrients = { kcal: e[0] * factor, protein: e[1] * factor, carbs: e[2] * factor, fat: e[3] * factor }
  if (e[4]) n.caffeine = e[4] * factor
  if (e[5]) n.alcohol = e[5] * factor
  return n
}

export function openEatingOut(date: string, meal: Meal) {
  openSheet(<EatingOut date={date} meal={meal} />)
}

function EatingOut(props: { date: string; meal: Meal }) {
  const [q, setQ] = useState('')
  const [meal, setMeal] = useState<Meal>(props.meal)
  const list = useMemo(() => {
    const tokens = q.toLowerCase().split(/\s+/).filter(Boolean)
    if (!tokens.length) return DISHES
    return DISHES.filter((d) => {
      const hay = `${d.name} ${d.tags ?? ''}`.toLowerCase()
      return tokens.every((t) => hay.includes(t))
    })
  }, [q])

  return (
    <SheetPage
      title="Eating out"
      footer={<div className="muted small eo-foot">Restaurant portions vary a lot. These are rough estimates for typical US portions.</div>}
    >
      <div className="chips plan-gap">
        {MEALS.map((m) => (
          <Chip key={m.value} on={meal === m.value} onClick={() => setMeal(m.value)}>
            {m.label}
          </Chip>
        ))}
      </div>
      <div className="search plan-gap">
        <IconSearch />
        <input placeholder="Burger, pizza, pho, latte…" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
        {q && (
          <button className="link" onClick={() => setQ('')}>
            Clear
          </button>
        )}
      </div>
      <Card>
        {list.map((d) => {
          const reg = d.est[1]
          const per = d.unit ? ` per ${d.unit[0]}` : ''
          return (
            <Row
              key={d.name}
              onClick={() => openSheet(<DishSheet dish={d} date={props.date} meal={meal} />)}
              title={d.name}
              sub={`${d.sizes[0]} ${fmt(d.est[0][0])} · ${d.sizes[1]} ${fmt(reg[0])} · ${d.sizes[2]} ${fmt(d.est[2][0])}${per}`}
              right={
                <span>
                  <span className="plan-kcal">≈{fmt(reg[0])}</span>
                  <span className="plan-per">{d.unit ? `/${d.unit[0]}` : ''}</span>
                </span>
              }
            />
          )
        })}
        {!list.length && <Empty title="No match" sub="Try a simpler word, or use Quick add with your own estimate." />}
      </Card>
    </SheetPage>
  )
}

function Numbered(props: { n: string; label: string }) {
  return (
    <span>
      <span className="idx">{props.n}</span>
      {props.label}
    </span>
  )
}

function DishSheet(props: { dish: Dish; date: string; meal: Meal }) {
  const d = props.dish
  const [size, setSize] = useState(1)
  const [qty, setQty] = useState(d.qty ?? 1)
  const [adjust, setAdjust] = useState(0)
  const [meal, setMeal] = useState<Meal>(props.meal)
  const step = d.step ?? (d.unit ? 1 : 0.5)
  const factor = qty * (1 + adjust / 100)
  const n = toNutrients(d.est[size], factor)
  const unitWord = d.unit ? (qty === 1 ? d.unit[0] : d.unit[1]) : qty === 1 ? 'order' : 'orders'

  const log = () => {
    const parts = [d.sizes[size]]
    if (qty !== 1) parts.push(`× ${fmt(qty, 2)}${d.unit ? ` ${unitWord}` : ''}`)
    if (adjust) parts.push(adjust > 0 ? 'generous' : 'light')
    logPortion(props.date, meal, quickPortion(`${d.name} (${parts.join(', ')})`, n))
    toast(`Logged ${d.name}`)
    closeSheet()
    closeSheet()
  }

  return (
    <SheetPage
      title={d.name}
      footer={
        <button className="btn primary block" onClick={log}>
          Log {fmt(n.kcal)} kcal to {MEALS.find((m) => m.value === meal)!.label}
        </button>
      }
    >
      <Card title={<Numbered n="01" label="Size" />} className="eo-seg">
        <Segmented value={size} options={d.sizes.map((label, i) => ({ value: i, label }))} onChange={setSize} />
      </Card>
      <Card title={<Numbered n="02" label="How many" />}>
        <Stepper value={qty} onChange={setQty} step={step} min={step} max={d.unit ? 30 : 4} label={unitWord} />
      </Card>
      <Card title={<Numbered n="03" label="Portion felt" />} className="eo-seg">
        <Segmented
          value={adjust}
          options={[
            { value: -10, label: 'Light −10%' },
            { value: 0, label: 'As listed' },
            { value: 10, label: 'Generous +10%' },
          ]}
          onChange={setAdjust}
        />
      </Card>
      <Card className="hero">
        <div className="plan-sum">
          <span className="big-num">{fmt(n.kcal)}</span>
          <span className="label-xs">kcal</span>
        </div>
        <div className="stat-grid">
          <div className="stat">
            <div className="stat-val" style={{ color: 'var(--protein)' }}>
              {fmt(n.protein)}
              <span className="plan-unit">g</span>
            </div>
            <div className="stat-lbl">Protein</div>
          </div>
          <div className="stat">
            <div className="stat-val" style={{ color: 'var(--carbs)' }}>
              {fmt(n.carbs)}
              <span className="plan-unit">g</span>
            </div>
            <div className="stat-lbl">Carbs</div>
          </div>
          <div className="stat">
            <div className="stat-val" style={{ color: 'var(--fat)' }}>
              {fmt(n.fat)}
              <span className="plan-unit">g</span>
            </div>
            <div className="stat-lbl">Fat</div>
          </div>
        </div>
        {(n.caffeine || n.alcohol) && (
          <div className="muted small plan-gap-top">
            {n.caffeine ? `About ${fmt(n.caffeine)} mg caffeine` : `About ${fmt(n.alcohol)} g alcohol`}
          </div>
        )}
      </Card>
      <div className="chips">
        {MEALS.map((m) => (
          <Chip key={m.value} on={meal === m.value} onClick={() => setMeal(m.value)}>
            {m.label}
          </Chip>
        ))}
      </div>
    </SheetPage>
  )
}
