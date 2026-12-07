import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import './restaurants.css'
import type { Meal, Portion } from '../../types'
import { SheetPage, Card, Row, Chip, Empty, Segmented, Toggle, TextField } from '../../ui/kit'
import { openSheet, closeSheet, toast } from '../../ui/nav'
import { IconSearch, IconStar, IconPlus } from '../../ui/icons'
import { setState, uid, useAppState, useStore } from '../../store'
import { logPortion, logPortions, toggleFavorite } from '../../actions'
import { fmt, portionNutrients, totalOf } from '../../nutrients'
import { MEALS, NutritionTable } from '../../screens/FoodDetail'
import {
  CHAINS,
  CHAIN_BY_ID,
  loadChain,
  menuPortion,
  itemKcal,
  searchMenus,
  type ChainInfo,
  type ChainMenu,
  type MenuHit,
  type MenuItem,
  type MenuMod,
  type MenuRole,
} from './data'

type PickHandler = (p: Portion, meal: Meal) => void

type Ctx = { date: string; meal: Meal; onPick?: PickHandler; pickLabel?: string }

function contrastText(hex: string): string {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#111111' : '#ffffff'
}

function brandStyle(c: Pick<ChainInfo, 'colors'>): CSSProperties {
  return { '--brand': c.colors[0], '--brand2': c.colors[1], '--brand-text': contrastText(c.colors[0]) } as CSSProperties
}

function deliver(ctx: Ctx, p: Portion, meal: Meal) {
  if (ctx.onPick) {
    ctx.onPick(p, meal)
    toast('Added')
  } else {
    logPortion(ctx.date, meal, p)
    toast(`Logged ${p.food.name}`)
  }
}

export function openRestaurants(date: string, meal: Meal, onPick?: PickHandler, pickLabel?: string) {
  openSheet(<RestaurantPicker ctx={{ date, meal, onPick, pickLabel }} />)
}

export function openChain(chainId: string, date: string, meal: Meal, onPick?: PickHandler, pickLabel?: string) {
  openSheet(<ChainSheet chainId={chainId} ctx={{ date, meal, onPick, pickLabel }} />)
}

export function openMenuItem(chain: ChainMenu, item: MenuItem, date: string, meal: Meal, onPick?: PickHandler, pickLabel?: string) {
  openSheet(<ItemSheet chain={chain} item={item} ctx={{ date, meal, onPick, pickLabel }} />)
}

function RestaurantPicker(props: { ctx: Ctx }) {
  const s = useAppState()
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<MenuHit[] | null>(null)
  const [kind, setKind] = useState('All')

  useEffect(() => {
    const query = q.trim()
    if (!query) {
      setHits(null)
      return
    }
    const t = window.setTimeout(() => searchMenus(query, 30).then(setHits), 150)
    return () => window.clearTimeout(t)
  }, [q])

  const recent = useMemo(() => {
    const seen: string[] = []
    for (const e of [...s.diary].sort((a, b) => b.time - a.time)) {
      if (e.food.source !== 'restaurant') continue
      const chainId = e.food.id.split(':')[1]
      if (chainId && !seen.includes(chainId)) seen.push(chainId)
      if (seen.length >= 4) break
    }
    return seen
  }, [s.diary])

  const kinds = ['All', ...Array.from(new Set(CHAINS.map((c) => c.kind)))]
  const favs = CHAINS.filter((c) => s.favorites.includes(`chain:${c.id}`))
  const list = CHAINS.filter((c) => kind === 'All' || c.kind === kind).sort((a, b) => {
    const fa = s.favorites.includes(`chain:${a.id}`) ? 0 : 1
    const fb = s.favorites.includes(`chain:${b.id}`) ? 0 : 1
    return fa - fb
  })

  return (
    <SheetPage title={props.ctx.onPick ? props.ctx.pickLabel ?? 'Restaurants' : 'Restaurants'}>
      <div className="search" style={{ marginBottom: 12 }}>
        <IconSearch />
        <input placeholder="Big Mac, spicy chicken, latte…" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
        {q && (
          <button className="link" onClick={() => setQ('')}>
            Clear
          </button>
        )}
      </div>

      {hits ? (
        <Card title="Menu items">
          {hits.map((h, i) => (
            <Row
              key={`${h.chain.id}:${h.item.id}`}
              onClick={() => openMenuItem(h.chain, h.item, props.ctx.date, props.ctx.meal, props.ctx.onPick, props.ctx.pickLabel)}
              title={
                <>
                  <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                  {h.item.name}
                </>
              }
              sub={
                <>
                  <span className="rs-chip-mini" style={brandStyle(h.chain)}>
                    {h.chain.name}
                  </span>{' '}
                  {h.item.sizes.length > 1 ? `${h.item.sizes.length} sizes` : h.item.category}
                </>
              }
              right={<span className="rs-kcal">{fmt(itemKcal(h.item))}</span>}
            />
          ))}
          {!hits.length && <Empty title="No menu items found" sub="Try a different word, or browse a restaurant below." />}
        </Card>
      ) : (
        <>
          {(recent.length > 0 || favs.length > 0) && (
            <>
              <div className="section-label">Your spots</div>
              <div className="rs-strip">
                {Array.from(new Set([...favs.map((f) => f.id), ...recent])).map((id) => (
                  <ChainTile key={id} chain={CHAIN_BY_ID[id]} small onClick={() => openChain(id, props.ctx.date, props.ctx.meal, props.ctx.onPick, props.ctx.pickLabel)} />
                ))}
              </div>
            </>
          )}
          <div className="chips" style={{ margin: '6px 0 10px' }}>
            {kinds.map((k) => (
              <Chip key={k} on={kind === k} onClick={() => setKind(k)}>
                {k}
              </Chip>
            ))}
          </div>
          <div className="rs-grid">
            {list.map((c, i) => (
              <ChainTile key={c.id} chain={c} index={i} fav={s.favorites.includes(`chain:${c.id}`)} onClick={() => openChain(c.id, props.ctx.date, props.ctx.meal, props.ctx.onPick, props.ctx.pickLabel)} />
            ))}
          </div>
          <div className="muted small" style={{ marginTop: 14 }}>
            Menus and nutrition come from each chain’s own published US nutrition information. Restaurants change recipes, so treat numbers as close, not exact.
          </div>
        </>
      )}
    </SheetPage>
  )
}

function ChainTile(props: { chain: ChainInfo; onClick: () => void; small?: boolean; fav?: boolean; index?: number }) {
  return (
    <button className={`rs-tile ${props.small ? 'small' : ''}`} style={{ ...brandStyle(props.chain), animationDelay: `${(props.index ?? 0) * 25}ms` }} onClick={props.onClick}>
      <span className="rs-tile-name">{props.chain.name}</span>
      {!props.small && <span className="rs-tile-kind">{props.chain.kind}</span>}
      {props.fav && <span className="rs-tile-fav">★</span>}
    </button>
  )
}

function ChainSheet(props: { chainId: string; ctx: Ctx }) {
  const info = CHAIN_BY_ID[props.chainId]
  const [menu, setMenu] = useState<ChainMenu | null | undefined>(undefined)
  const [cat, setCat] = useState<string>('All')
  const fav = useStore((s) => s.favorites.includes(`chain:${props.chainId}`))
  const usuals = useStore((s) => s.savedMeals)
  const mine = usuals.filter((m) => m.chain === props.chainId)

  useEffect(() => {
    loadChain(props.chainId).then(setMenu)
  }, [props.chainId])

  const items = menu ? menu.items.filter((i) => cat === 'All' || i.category === cat) : []
  const hasCombo = !!menu && menu.items.some((i) => i.role === 'main') && menu.items.length > 1

  return (
    <SheetPage
      title={info.name}
      right={
        <button className="link" style={{ color: fav ? 'var(--warn)' : 'var(--muted)' }} onClick={() => toggleFavorite(`chain:${props.chainId}`)} aria-label="Favorite restaurant">
          <IconStar filled={fav} />
        </button>
      }
    >
      <div className="rs-hero" style={brandStyle(info)}>
        <div className="rs-hero-name">{info.name}</div>
        <div className="rs-hero-meta">
          {info.kind}
          {menu ? ` · ${menu.items.length} items` : ''}
        </div>
      </div>

      {menu === undefined && <div className="loading">Loading menu…</div>}
      {menu === null && <Empty title="Menu not available" sub="This restaurant’s menu couldn’t be loaded. Check your connection, or search for the item in Add food." />}

      {menu && (
        <>
          {mine.length > 0 && (
            <Card title="Your usual" className="hero">
              {mine.map((m) => {
                const n = totalOf(m.items)
                return (
                  <Row
                    key={m.id}
                    title={m.name}
                    sub={m.items.map((p) => p.food.name).join(' · ')}
                    right={
                      <button
                        className="btn primary"
                        style={{ minHeight: 36, fontSize: 18, padding: '0 14px' }}
                        onClick={() => {
                          if (props.ctx.onPick) m.items.forEach((p) => props.ctx.onPick!(p, props.ctx.meal))
                          else logPortions(props.ctx.date, props.ctx.meal, m.items)
                          toast(`Logged ${m.name}`)
                        }}
                      >
                        {fmt(n.kcal)} · Log
                      </button>
                    }
                  />
                )
              })}
            </Card>
          )}

          {hasCombo && (
            <button className="btn primary block" style={{ marginBottom: 14 }} onClick={() => openSheet(<ComboSheet chain={menu} ctx={props.ctx} />)}>
              Build your meal
            </button>
          )}

          <div className="chips rs-cats">
            {['All', ...menu.categories].map((c) => (
              <Chip key={c} on={cat === c} onClick={() => setCat(c)}>
                {c}
              </Chip>
            ))}
          </div>

          {(cat === 'All' ? menu.categories : [cat]).map((c) => {
            const list = items.filter((i) => i.category === c)
            if (!list.length) return null
            return (
              <Card key={c} title={c}>
                {list.map((item, i) => (
                  <Row
                    key={item.id}
                    onClick={() => openMenuItem(menu, item, props.ctx.date, props.ctx.meal, props.ctx.onPick, props.ctx.pickLabel)}
                    title={
                      <>
                        <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                        {item.name}
                      </>
                    }
                    sub={itemSub(item)}
                    right={
                      <div className="rs-right">
                        <span className="rs-kcal">{fmt(itemKcal(item))}</span>
                        <button
                          className="icon-btn rs-quick"
                          onClick={(e) => {
                            e.stopPropagation()
                            deliver(props.ctx, menuPortion(menu, item, item.sizes[0]), props.ctx.meal)
                          }}
                          aria-label={`Quick log ${item.name}`}
                        >
                          <IconPlus />
                        </button>
                      </div>
                    }
                  />
                ))}
              </Card>
            )
          })}

          <div className="rs-source">
            <div className="label-xs">Source</div>
            {menu.sources.map((src) => (
              <a key={src.url} href={src.url} target="_blank" rel="noreferrer">
                {src.official ? `${menu.name} nutrition` : 'Published nutrition (third-party copy)'}
                {src.sourceDate ? ` · ${src.sourceDate}` : src.fetched ? ` · checked ${src.fetched}` : ''}
              </a>
            ))}
          </div>
        </>
      )}
    </SheetPage>
  )
}

function itemSub(item: MenuItem): string {
  const n = item.sizes[0].n
  const parts = []
  if (item.sizes.length > 1) parts.push(`${item.sizes.map((s) => s.label).join(' / ')}`)
  if (n.protein != null) parts.push(`${fmt(n.protein)}p ${fmt(n.carbs)}c ${fmt(n.fat)}f`)
  return parts.join(' · ')
}

function ItemSheet(props: { chain: ChainMenu; item: MenuItem; ctx: Ctx }) {
  const { chain, item } = props
  const [sizeIdx, setSizeIdx] = useState(Math.min(item.sizes.length - 1, Math.floor((item.sizes.length - 1) / 2)))
  const [mods, setMods] = useState<MenuMod[]>([])
  const [qty, setQty] = useState(1)
  const [meal, setMeal] = useState<Meal>(props.ctx.meal)
  const size = item.sizes[sizeIdx]
  const portion = menuPortion(chain, item, size, mods, qty)
  const n = portionNutrients(portion)

  return (
    <SheetPage
      title={chain.name}
      footer={
        <button
          className="btn primary block"
          onClick={() => {
            deliver(props.ctx, portion, meal)
            closeSheet()
          }}
        >
          {props.ctx.onPick ? props.ctx.pickLabel ?? 'Add' : `Add to ${MEALS.find((m) => m.value === meal)!.label}`} · {fmt(n.kcal)}
        </button>
      }
    >
      <div className="rs-item-head" style={brandStyle(chain)}>
        <span className="rs-chip-mini">{chain.name}</span>
        <h2 className="food-title">{item.name}</h2>
      </div>

      <Card className="hero">
        <div className="rs-kcal-big">
          <span className="big-num">{fmt(n.kcal)}</span>
          <span className="label-xs">calories</span>
        </div>
        <div className="stat-grid" style={{ marginTop: 10 }}>
          <div className="stat">
            <div className="stat-val" style={{ color: 'var(--protein)' }}>
              {fmt(n.protein, 1)}
            </div>
            <div className="stat-lbl">Protein g</div>
          </div>
          <div className="stat">
            <div className="stat-val" style={{ color: 'var(--carbs)' }}>
              {fmt(n.carbs, 1)}
            </div>
            <div className="stat-lbl">Carbs g</div>
          </div>
          <div className="stat">
            <div className="stat-val" style={{ color: 'var(--fat)' }}>
              {fmt(n.fat, 1)}
            </div>
            <div className="stat-lbl">Fat g</div>
          </div>
        </div>
      </Card>

      {item.sizes.length > 1 && (
        <Card title="Size">
          <Segmented value={sizeIdx} options={item.sizes.map((s, i) => ({ value: i, label: s.label }))} onChange={setSizeIdx} />
          {(size.grams || size.ml) && (
            <div className="muted small" style={{ marginTop: 8 }}>
              {size.grams ? `${fmt(size.grams)} g` : `${fmt(size.ml)} ml`}
            </div>
          )}
        </Card>
      )}

      {item.mods && item.mods.length > 0 && (
        <Card title="Make it your way">
          {item.mods.map((m) => (
            <Toggle
              key={m.label}
              label={m.label}
              sub={`${(m.n.kcal ?? 0) > 0 ? '+' : ''}${fmt(m.n.kcal ?? 0)} kcal`}
              value={mods.includes(m)}
              onChange={(on) => setMods((cur) => (on ? [...cur, m] : cur.filter((x) => x !== m)))}
            />
          ))}
        </Card>
      )}

      <Card title="How many">
        <div className="rs-stepper">
          <button className="icon-btn" onClick={() => setQty((q) => Math.max(0.5, q - (q > 1 ? 1 : 0.5)))} aria-label="Fewer">
            −
          </button>
          <span className="big-num">{qty}</span>
          <button className="icon-btn" onClick={() => setQty((q) => (q < 1 ? 1 : q + 1))} aria-label="More">
            +
          </button>
        </div>
        {!props.ctx.onPick && (
          <div className="chips" style={{ marginTop: 12 }}>
            {MEALS.map((m) => (
              <Chip key={m.value} on={meal === m.value} onClick={() => setMeal(m.value)}>
                {m.label}
              </Chip>
            ))}
          </div>
        )}
      </Card>

      <Card title="Nutrition">
        <NutritionTable n={n} />
      </Card>
    </SheetPage>
  )
}

type Slot = { item: MenuItem; sizeIdx: number } | null

function ComboSheet(props: { chain: ChainMenu; ctx: Ctx }) {
  const { chain } = props
  const [main, setMain] = useState<Slot>(null)
  const [side, setSide] = useState<Slot>(null)
  const [drink, setDrink] = useState<Slot>(null)
  const [extras, setExtras] = useState<Slot[]>([])
  const [meal, setMeal] = useState<Meal>(props.ctx.meal)
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState(`My ${chain.name} usual`)

  const slots = [main, side, drink, ...extras].filter((x): x is NonNullable<Slot> => !!x)
  const portions = slots.map((sl) => menuPortion(chain, sl.item, sl.item.sizes[sl.sizeIdx]))
  const total = totalOf(portions)

  const pick = (roles: MenuRole[], title: string, set: (s: Slot) => void) =>
    openSheet(<SlotPicker chain={chain} roles={roles} title={title} onPick={(item) => set({ item, sizeIdx: Math.floor((item.sizes.length - 1) / 2) })} />)

  const slotCard = (label: string, slot: Slot, set: (s: Slot) => void, roles: MenuRole[], idx: string) => (
    <Card
      title={
        <>
          <span className="idx">{idx}</span>
          {label}
        </>
      }
      right={
        slot ? (
          <button className="link" style={{ color: 'var(--bad)' }} onClick={() => set(null)}>
            Remove
          </button>
        ) : null
      }
    >
      {slot ? (
        <>
          <Row title={slot.item.name} onClick={() => pick(roles, label, set)} right={<span className="rs-kcal">{fmt(slot.item.sizes[slot.sizeIdx].n.kcal)}</span>} />
          {slot.item.sizes.length > 1 && (
            <Segmented value={slot.sizeIdx} options={slot.item.sizes.map((s, i) => ({ value: i, label: s.label }))} onChange={(v) => set({ ...slot, sizeIdx: v })} />
          )}
        </>
      ) : (
        <button className="btn block" onClick={() => pick(roles, label, set)}>
          Choose {label.toLowerCase()}
        </button>
      )}
    </Card>
  )

  return (
    <SheetPage
      title="Build your meal"
      footer={
        <div className="btn-row">
          <button className="btn" disabled={!slots.length} onClick={() => setNaming(true)}>
            Save usual
          </button>
          <button
            className="btn primary"
            disabled={!slots.length}
            onClick={() => {
              if (props.ctx.onPick) portions.forEach((p) => props.ctx.onPick!(p, meal))
              else logPortions(props.ctx.date, meal, portions)
              toast(`Logged ${fmt(total.kcal)} kcal meal`)
              closeSheet()
            }}
          >
            Log · {fmt(total.kcal)}
          </button>
        </div>
      }
    >
      <div className="rs-hero compact" style={brandStyle(chain)}>
        <div className="rs-hero-name">{chain.name}</div>
        <div className="rs-hero-meta">
          {fmt(total.kcal)} kcal · {fmt(total.protein)}p {fmt(total.carbs)}c {fmt(total.fat)}f
        </div>
      </div>

      {naming && (
        <Card title="Save as your usual" className="hero">
          <TextField value={name} onChange={setName} autoFocus />
          <button
            className="btn primary block"
            disabled={!name.trim()}
            onClick={() => {
              setState((s) => {
                s.savedMeals.unshift({ id: uid(), name: name.trim(), items: portions, chain: chain.id })
              })
              setNaming(false)
              toast('Saved. It’s at the top of this menu next time.')
            }}
          >
            Save
          </button>
        </Card>
      )}

      {slotCard('Main', main, setMain, ['main', 'breakfast'], '01')}
      {slotCard('Side', side, setSide, ['side'], '02')}
      {slotCard('Drink', drink, setDrink, ['drink'], '03')}
      {extras.map((ex, i) =>
        slotCard(
          'Extra',
          ex,
          (v) => setExtras((cur) => (v ? cur.map((c, j) => (j === i ? v : c)) : cur.filter((_, j) => j !== i))),
          ['dessert', 'extra', 'side', 'main', 'drink', 'breakfast'],
          String(i + 4).padStart(2, '0'),
        ),
      )}
      <button
        className="btn block"
        style={{ marginBottom: 14 }}
        onClick={() => pick(['dessert', 'extra', 'side', 'main', 'drink', 'breakfast'], 'Extra', (v) => v && setExtras((cur) => [...cur, v]))}
      >
        + Add a topping, side, sauce or dessert
      </button>

      {!props.ctx.onPick && (
        <div className="chips">
          {MEALS.map((m) => (
            <Chip key={m.value} on={meal === m.value} onClick={() => setMeal(m.value)}>
              {m.label}
            </Chip>
          ))}
        </div>
      )}
    </SheetPage>
  )
}

function SlotPicker(props: { chain: ChainMenu; roles: MenuRole[]; title: string; onPick: (item: MenuItem) => void }) {
  const [q, setQ] = useState('')
  const list = props.chain.items.filter((i) => props.roles.includes(i.role) && (!q.trim() || i.name.toLowerCase().includes(q.trim().toLowerCase())))
  const cats = props.chain.categories.filter((c) => list.some((i) => i.category === c))
  return (
    <SheetPage title={`Choose ${props.title.toLowerCase()}`}>
      <div className="search" style={{ marginBottom: 12 }}>
        <IconSearch />
        <input placeholder="Filter…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {cats.map((c) => (
        <Card key={c} title={c}>
          {list
            .filter((i) => i.category === c)
            .map((item) => (
              <Row
                key={item.id}
                title={item.name}
                sub={itemSub(item)}
                right={<span className="rs-kcal">{fmt(itemKcal(item))}</span>}
                onClick={() => {
                  props.onPick(item)
                  closeSheet()
                }}
              />
            ))}
        </Card>
      ))}
      {!list.length && <Empty title="Nothing here" sub="This restaurant doesn’t list items of this type." />}
    </SheetPage>
  )
}
