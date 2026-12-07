import { useMemo } from 'react'
import type { NutrientKey } from '../../types'
import { useAppState } from '../../store'
import { NUTRIENTS, NUTRIENT_BY_KEY, fmtNutrient, portionNutrients, type NutrientInfo } from '../../nutrients'
import { Card, Empty, Progress, SheetPage } from '../../ui/kit'
import { openSheet } from '../../ui/nav'
import { IconChevronRight } from '../../ui/icons'
import { recentLogged, type InsightData } from './data'

type NutrientRow = { info: NutrientInfo; avg: number; target: number; pct: number; status: 'low' | 'high' | '' }

export function NutrientsCard(props: { d: InsightData }) {
  const d = props.d
  const recent = useMemo(() => recentLogged(d), [d])
  const targetKcal = d.target(d.today).kcal
  const rows = useMemo<NutrientRow[]>(() => {
    const n = recent.dates.length
    if (!n) return []
    return NUTRIENTS.filter((x) => x.kind !== 'macro' && x.target).map((info) => {
      let sum = 0
      for (const date of recent.dates) sum += d.intake.get(date)?.[info.key] ?? 0
      const avg = sum / n
      const target = info.target ? info.target(d.s.profile.sex, targetKcal) : 0
      const pct = target > 0 ? avg / target : 0
      const status = info.kind === 'target' && pct < 0.7 ? 'low' : info.kind === 'limit' && pct > 1 ? 'high' : ''
      return { info, avg, target, pct, status }
    })
  }, [d, recent, targetKcal])

  const flagged = rows.filter((r) => r.status).length

  return (
    <Card
      title="Nutrients"
      right={
        rows.length ? (
          <span className="label-xs">
            {recent.withToday ? 'Today so far' : `Avg of ${recent.dates.length} logged ${recent.dates.length === 1 ? 'day' : 'days'}`}
          </span>
        ) : undefined
      }
    >
      {!rows.length ? (
        <Empty title="Nothing to average yet" sub="Log a few days of meals to see fiber, sodium, vitamins and more against daily targets." />
      ) : (
        <>
          <div className="muted small in-gap">
            {flagged ? `${flagged} ${flagged === 1 ? 'nutrient needs' : 'nutrients need'} a look.` : 'Nothing stands out. Nice balance.'} Tap any row to see which foods it came from.
          </div>
          {rows.map((r) => (
            <button key={r.info.key} className="in-nutr" onClick={() => openSheet(<NutrientSources nutrient={r.info.key} dates={recent.dates} avg={r.avg} target={r.target} />)}>
              <div className="in-nutr-top">
                <span className="in-nutr-name">
                  {r.info.label}
                  {r.status === 'low' && <span className="pill warn">Low</span>}
                  {r.status === 'high' && <span className="pill bad">High</span>}
                </span>
                <span className="in-nutr-num">
                  <strong>{fmtNutrient(r.info.key, r.avg)}</strong>
                  <span className="muted">
                    {' '}
                    / {fmtNutrient(r.info.key, r.target)} {r.info.kind === 'limit' ? 'max' : ''}
                  </span>
                </span>
                <span className="in-chev">
                  <IconChevronRight />
                </span>
              </div>
              <Progress
                value={r.avg}
                max={r.target}
                over={r.info.kind === 'limit' ? 'bad' : undefined}
                color={r.info.kind === 'target' ? (r.pct >= 0.7 ? 'var(--good)' : 'var(--warn)') : 'var(--muted)'}
              />
            </button>
          ))}
          <div className="muted small in-gap-top">
            Packaged foods and many branded items don’t list vitamins and minerals, so these totals can come out lower than what you really ate.
          </div>
        </>
      )}
    </Card>
  )
}

function NutrientSources(props: { nutrient: NutrientKey; dates: string[]; avg: number; target: number }) {
  const s = useAppState()
  const info = NUTRIENT_BY_KEY[props.nutrient]
  const data = useMemo(() => {
    const set = new Set(props.dates)
    const by = new Map<string, { name: string; amount: number; times: number }>()
    let items = 0
    let withData = 0
    let total = 0
    for (const e of s.diary) {
      if (!set.has(e.date)) continue
      items++
      const v = portionNutrients(e)[props.nutrient]
      if (v == null) continue
      withData++
      if (v <= 0) continue
      total += v
      const key = e.food.id || e.food.name
      const row = by.get(key) ?? { name: e.food.name, amount: 0, times: 0 }
      row.amount += v
      row.times++
      by.set(key, row)
    }
    const list = [...by.values()].sort((a, b) => b.amount - a.amount).slice(0, 15)
    return { list, items, withData, total }
  }, [s.diary, props.dates, props.nutrient])

  const days = props.dates.length
  return (
    <SheetPage title={info.label}>
      <div className="stat-grid in-gap">
        <div className="stat">
          <div className="stat-val">{fmtNutrient(props.nutrient, props.avg)}</div>
          <div className="stat-lbl">Daily average</div>
        </div>
        <div className="stat">
          <div className="stat-val">{fmtNutrient(props.nutrient, props.target)}</div>
          <div className="stat-lbl">{info.kind === 'limit' ? 'Daily limit' : 'Daily target'}</div>
        </div>
        <div className="stat">
          <div className="stat-val">{props.target > 0 ? `${Math.round((props.avg / props.target) * 100)}%` : '–'}</div>
          <div className="stat-lbl">Of {info.kind === 'limit' ? 'limit' : 'target'}</div>
        </div>
      </div>
      <div className="section-label">
        Top sources · {days === 1 ? '1 day' : `${days} days`}
      </div>
      <Card>
        {data.list.length ? (
          data.list.map((r, i) => {
            const share = data.total > 0 ? r.amount / data.total : 0
            return (
              <div key={r.name} className="in-source">
                <div className="in-source-top">
                  <span className="in-source-name">
                    <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                    {r.name}
                  </span>
                  <span className="in-source-num">
                    <strong>{fmtNutrient(props.nutrient, r.amount)}</strong> <span className="muted">· {Math.round(share * 100)}%</span>
                  </span>
                </div>
                <div className="progress in-source-bar">
                  <div className="progress-fill" style={{ width: `${Math.max(2, share * 100)}%`, background: 'var(--accent)' }} />
                </div>
                <div className="muted small">{r.times === 1 ? 'Logged once' : `Logged ${r.times} times`}</div>
              </div>
            )
          })
        ) : (
          <div className="muted small">None of the foods you logged list {info.label.toLowerCase()}.</div>
        )}
      </Card>
      <div className="muted small">
        {data.withData} of {data.items} logged {data.items === 1 ? 'item lists' : 'items list'} {info.label.toLowerCase()}. Foods without the data count as zero, so the real total may be higher.
      </div>
    </SheetPage>
  )
}
