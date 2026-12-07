import './progress.css'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AppState, WeightEntry } from '../../types'
import { useAppState, setState } from '../../store'
import { addDays, daysBetween, formatDay, formatShort, today } from '../../dates'
import { displayToKg, kgToDisplay, projection, sortedWeights, trendAt, trendRateKgPerWeek, trendSeries, weightUnit, type TrendPoint } from '../../calc'
import { Card, Empty, NumberField, Progress, Row, SheetPage } from '../../ui/kit'
import { closeSheet, openSheet, toast } from '../../ui/nav'
import { openActions } from '../../ui/actionsheet'
import { setWeight } from '../../actions'
import { LineChart, type LinePoint } from '../../ui/charts'
import { MeasurementsCard } from './measurements'
import { PhotosCard } from './photos'
import { DateField, changeTone, dateWithYear, round1, signed } from './shared'

export default function ProgressTab() {
  const s = useAppState()
  const series = useMemo(() => trendSeries(s), [s])
  const sorted = useMemo(() => sortedWeights(s), [s])
  return (
    <div className="screen">
      <div className="screen-title">
        <h1>Progress</h1>
      </div>
      <WeighInCard s={s} series={series} sorted={sorted} />
      <TrendCard s={s} series={series} />
      <ProjectionCard s={s} series={series} />
      <HistoryCard s={s} sorted={sorted} />
      <MeasurementsCard />
      <PhotosCard series={series} />
    </div>
  )
}

function plausible(v: number | undefined, units: 'metric' | 'imperial'): v is number {
  if (v == null || !Number.isFinite(v)) return false
  const kg = displayToKg(v, units)
  return kg >= 20 && kg <= 400
}

function trendChange(series: TrendPoint[], days: number): { change: number; days: number } | null {
  if (series.length < 2) return null
  const last = series[series.length - 1]
  let from = addDays(last.date, -days)
  if (from < series[0].date) from = series[0].date
  const span = daysBetween(from, last.date)
  if (span < 1) return null
  const t0 = trendAt(series, from)
  return t0 == null ? null : { change: last.trend - t0, days: span }
}

function WeighInCard(props: { s: AppState; series: TrendPoint[]; sorted: WeightEntry[] }) {
  const { s, series, sorted } = props
  const units = s.profile.units
  const unit = weightUnit(units)
  const t = today()
  const todayKg = s.weights.find((w) => w.date === t)?.kg
  const [value, setValue] = useState<number | undefined>(todayKg != null ? round1(kgToDisplay(todayKg, units)) : undefined)
  useEffect(() => {
    if (todayKg != null) setValue(round1(kgToDisplay(todayKg, units)))
  }, [todayKg, units])

  const last = sorted[sorted.length - 1]
  const trend = series.length ? series[series.length - 1].trend : undefined
  const week = trendChange(series, 7)
  const month = trendChange(series, 30)

  const save = () => {
    if (!plausible(value, units)) {
      toast('That doesn’t look like a weight')
      return
    }
    setWeight(t, displayToKg(value, units))
    ;(document.activeElement as HTMLElement | null)?.blur()
    toast(`Saved ${round1(value)} ${unit}`)
  }

  return (
    <Card
      className="hero"
      title="Weigh-in"
      right={
        <button className="link" onClick={() => openSheet(<WeightEditor />)}>
          Other day
        </button>
      }
    >
      {trend != null ? (
        <div className="pg-weigh">
          <div className="pg-weigh-main">
            <div className="label-xs">Trend weight</div>
            <div className="pg-hero">
              <span className="pg-hero-num">{round1(kgToDisplay(trend, units)).toFixed(1)}</span>
              <span className="pg-hero-unit">{unit}</span>
            </div>
            {last && (
              <div className="pg-scale">
                Scale <span className="pg-scale-val">{round1(kgToDisplay(last.kg, units)).toFixed(1)}</span> · {formatDay(last.date)}
              </div>
            )}
          </div>
          <div className="pg-deltas">
            <Delta label="7 days" data={week} s={s} />
            <Delta label="30 days" data={month} s={s} />
          </div>
        </div>
      ) : (
        <div className="muted small pg-gap">Log your first weigh-in. Your trend weight smooths out day-to-day water swings so you can see real change.</div>
      )}
      <div className="pg-weigh-input">
        <NumberField
          label={todayKg != null ? 'Today (saved)' : 'Today’s weight'}
          value={value}
          onChange={setValue}
          suffix={unit}
          placeholder={last ? round1(kgToDisplay(last.kg, units)).toFixed(1) : ''}
        />
        <button className="btn primary" disabled={value == null} onClick={save}>
          {todayKg != null ? 'Update' : 'Save'}
        </button>
      </div>
      <div className="muted small">Weigh in the morning, after the bathroom and before eating, for the steadiest trend.</div>
    </Card>
  )
}

function Delta(props: { label: string; data: { change: number; days: number } | null; s: AppState }) {
  const units = props.s.profile.units
  if (!props.data) {
    return (
      <div className="stat pg-delta">
        <div className="pg-delta-val muted">–</div>
        <div className="stat-lbl">{props.label}</div>
      </div>
    )
  }
  const tone = changeTone(props.data.change, props.s.goals.mode)
  const short = props.label.startsWith(String(props.data.days)) ? props.label : `${props.data.days} ${props.data.days === 1 ? 'day' : 'days'}`
  return (
    <div className="stat pg-delta">
      <div className={`pg-delta-val ${tone}`}>
        {signed(kgToDisplay(props.data.change, units))} <span className="pg-delta-unit">{weightUnit(units)}</span>
      </div>
      <div className="stat-lbl">{short}</div>
    </div>
  )
}

const RANGES = [
  { value: '1M', days: 30 },
  { value: '3M', days: 91 },
  { value: '6M', days: 182 },
  { value: '1Y', days: 365 },
  { value: 'All', days: 0 },
]

function TrendCard(props: { s: AppState; series: TrendPoint[] }) {
  const { s, series } = props
  const units = s.profile.units
  const unit = weightUnit(units)
  const [range, setRange] = useState('3M')
  const points = useMemo<LinePoint[]>(() => {
    const days = RANGES.find((r) => r.value === range)?.days ?? 0
    const from = days ? addDays(today(), -days) : ''
    return series
      .filter((p) => p.date >= from)
      .map((p) => ({ x: p.date, y: p.kg != null ? kgToDisplay(p.kg, units) : undefined, trend: kgToDisplay(p.trend, units) }))
  }, [series, range, units])
  const goal = s.goals.targetWeightKg != null ? kgToDisplay(s.goals.targetWeightKg, units) : undefined
  const change = points.length > 1 ? (points[points.length - 1].trend ?? 0) - (points[0].trend ?? 0) : null

  return (
    <Card title="Weight trend" right={change != null ? <span className="pill num">{signed(change)} {unit} in view</span> : undefined}>
      {!series.length ? (
        <Empty title="Your chart starts here" sub="Weigh in a few mornings a week. The trend line needs about a week to settle." />
      ) : (
        <>
          <div className="chips pg-range">
            {RANGES.map((r) => (
              <button key={r.value} className={`chip ${range === r.value ? 'on' : ''}`} onClick={() => setRange(r.value)}>
                {r.value}
              </button>
            ))}
          </div>
          {points.length ? (
            <LineChart points={points} goal={goal} unit={unit} height={210} />
          ) : (
            <Empty
              title="No weigh-ins in this range"
              sub={`Your last weigh-in was ${dateWithYear(series[series.length - 1].date)}.`}
              action={
                <button className="btn" onClick={() => setRange('All')}>
                  Show all
                </button>
              }
            />
          )}
        </>
      )}
    </Card>
  )
}

function weeksText(weeks: number): string {
  if (weeks < 1) return 'under a week'
  const w = Math.round(weeks)
  if (w < 9) return `${w} ${w === 1 ? 'week' : 'weeks'}`
  return `${w} weeks, about ${Math.round(weeks / 4.345)} months`
}

function ProjectionCard(props: { s: AppState; series: TrendPoint[] }) {
  const { s, series } = props
  const units = s.profile.units
  const unit = weightUnit(units)
  const p = useMemo(() => projection(s), [s])
  const rate = useMemo(() => trendRateKgPerWeek(s), [s])
  const goalKg = s.goals.targetWeightKg
  const current = series.length ? series[series.length - 1].trend : undefined
  const start = series.length ? series[0].trend : undefined
  const fmtW = (kg: number) => `${round1(kgToDisplay(kg, units)).toFixed(1)} ${unit}`

  let rateTitle = 'Not enough data yet'
  let rateSub = 'Log about a week of weigh-ins to see your weekly rate.'
  if (rate != null) {
    const shown = Math.abs(kgToDisplay(rate, units))
    rateTitle = Math.abs(rate) < 0.05 ? 'Holding steady' : `${rate < 0 ? 'Losing' : 'Gaining'} ${shown.toFixed(shown < 1 ? 2 : 1)} ${unit}/week`
    rateSub = 'Your trend over the last 4 weeks'
  }

  let body: ReactNode
  if (goalKg == null) {
    body = <div className="notice">Set a goal weight in More → Goals to see when you’ll get there.</div>
  } else if (current == null) {
    body = <div className="muted small">Add a weigh-in to estimate when you’ll reach {fmtW(goalKg)}.</div>
  } else if (p && p.weeks === 0) {
    body = <div className="pg-proj-line">You’re at your goal weight of {fmtW(goalKg)}. Nice work.</div>
  } else if (p) {
    const planRate = kgToDisplay(s.goals.rateKgPerWeek, units)
    body = (
      <>
        <div className="pg-proj-line">
          At your current pace you’ll reach <strong>{fmtW(goalKg)}</strong> around <strong>{dateWithYear(p.etaDate)}</strong> ({weeksText(p.weeks)}).
        </div>
        <div className="muted small">
          {p.basis === 'trend'
            ? 'Based on your actual weight trend over the last 4 weeks.'
            : `Based on your planned rate of ${planRate.toFixed(planRate < 1 ? 2 : 1)} ${unit}/week, since ${rate == null ? 'there aren’t enough weigh-ins yet' : 'your trend isn’t heading toward the goal yet'}.`}
        </div>
      </>
    )
  } else {
    body = (
      <div className="muted small">
        {s.goals.rateKgPerWeek > 0
          ? `At this pace ${fmtW(goalKg)} is more than five years away, so there’s no date to show yet.`
          : 'Set a weekly rate in More → Goals to get an estimated date.'}
      </div>
    )
  }

  let pct: number | null = null
  if (goalKg != null && current != null && start != null && Math.abs(start - goalKg) > 0.2) {
    pct = Math.max(0, Math.min(1, (start - current) / (start - goalKg)))
  }

  return (
    <Card title="Projection">
      <Row title={rateTitle} sub={rateSub} />
      <div className="pg-proj">{body}</div>
      {pct != null && goalKg != null && current != null && start != null && (
        <div className="pg-goalbar">
          <div className="pg-goalbar-labels">
            <span className="muted">Start {fmtW(start)}</span>
            <span>
              <strong>{Math.round(pct * 100)}%</strong> <span className="muted">· {fmtW(Math.abs(goalKg - current))} to go</span>
            </span>
          </div>
          <Progress value={pct} max={1} color="var(--good)" />
        </div>
      )}
    </Card>
  )
}

function HistoryCard(props: { s: AppState; sorted: WeightEntry[] }) {
  const units = props.s.profile.units
  const unit = weightUnit(units)
  const [all, setAll] = useState(false)
  const rows = useMemo(() => {
    const list = props.sorted
    const out: { e: WeightEntry; diff?: number; prev?: string }[] = []
    for (let i = list.length - 1; i >= Math.max(0, list.length - 30); i--) {
      const prev = list[i - 1]
      out.push({ e: list[i], diff: prev ? list[i].kg - prev.kg : undefined, prev: prev?.date })
    }
    return out
  }, [props.sorted])
  if (!rows.length) return null
  const shown = all ? rows : rows.slice(0, 7)
  return (
    <Card title="Weigh-ins" right={<span className="label-xs">{props.sorted.length} total</span>}>
      {shown.map(({ e, diff, prev }) => (
        <Row
          key={e.date}
          title={formatDay(e.date)}
          sub={diff != null && prev ? `${signed(kgToDisplay(diff, units))} ${unit} vs ${formatShort(prev)}` : 'First weigh-in'}
          right={
            <span className="pg-hist-val">
              {round1(kgToDisplay(e.kg, units)).toFixed(1)} <span className="pg-hist-unit">{unit}</span>
            </span>
          }
          onClick={() => weightMenu(e)}
        />
      ))}
      {rows.length > 7 && (
        <button className="link pg-more" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show last ${rows.length}`}
        </button>
      )}
    </Card>
  )
}

function weightMenu(e: WeightEntry) {
  openActions(formatDay(e.date), [
    { label: 'Edit', run: () => openSheet(<WeightEditor date={e.date} kg={e.kg} />) },
    {
      label: 'Delete',
      danger: true,
      run: () => {
        setState((s) => {
          s.weights = s.weights.filter((w) => w.date !== e.date)
        })
        toast('Weigh-in deleted')
      },
    },
  ])
}

function WeightEditor(props: { date?: string; kg?: number }) {
  const s = useAppState()
  const units = s.profile.units
  const unit = weightUnit(units)
  const editing = props.date != null
  const [date, setDate] = useState(props.date ?? addDays(today(), -1))
  const existing = s.weights.find((w) => w.date === date)?.kg
  const [value, setValue] = useState<number | undefined>(props.kg != null ? round1(kgToDisplay(props.kg, units)) : undefined)
  useEffect(() => {
    if (!editing) setValue(existing != null ? round1(kgToDisplay(existing, units)) : undefined)
  }, [date])
  const save = () => {
    if (!plausible(value, units)) {
      toast('That doesn’t look like a weight')
      return
    }
    setWeight(date, displayToKg(value, units))
    toast('Weigh-in saved')
    closeSheet()
  }
  return (
    <SheetPage
      title={editing ? 'Edit weigh-in' : 'Add weigh-in'}
      footer={
        <button className="btn primary block" disabled={value == null} onClick={save}>
          Save
        </button>
      }
    >
      {editing ? <div className="section-label pg-first">{formatDay(date)}</div> : <DateField label="Date" value={date} onChange={setDate} />}
      <NumberField label="Weight" value={value} onChange={setValue} suffix={unit} autoFocus />
      {!editing && existing != null && <div className="muted small">This replaces the {round1(kgToDisplay(existing, units)).toFixed(1)} {unit} already logged that day.</div>}
    </SheetPage>
  )
}
