import { useMemo, useState } from 'react'
import type { Measurement, Sex } from '../../types'
import { useAppState, setState } from '../../store'
import { formatDay, formatShort, today } from '../../dates'
import { cmToDisplay, displayToCm, lengthUnit } from '../../calc'
import { Card, Empty, NumberField, Row, SheetPage, confirmAction } from '../../ui/kit'
import { closeSheet, openSheet, toast } from '../../ui/nav'
import { Sparkline } from '../../ui/charts'
import { DateField, round1, signed } from './shared'

type MetricKey = Exclude<keyof Measurement, 'date'>

const METRICS: { key: MetricKey; label: string; length: boolean }[] = [
  { key: 'waistCm', label: 'Waist', length: true },
  { key: 'hipsCm', label: 'Hips', length: true },
  { key: 'chestCm', label: 'Chest', length: true },
  { key: 'armCm', label: 'Arm', length: true },
  { key: 'thighCm', label: 'Thigh', length: true },
  { key: 'neckCm', label: 'Neck', length: true },
  { key: 'bodyFatPct', label: 'Body fat', length: false },
]

export function navyBodyFat(sex: Sex, heightCm: number, waistCm?: number, neckCm?: number, hipsCm?: number): number | null {
  if (!heightCm || waistCm == null || neckCm == null) return null
  let pct: number
  if (sex === 'male') {
    if (waistCm - neckCm <= 0) return null
    pct = 495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450
  } else {
    if (hipsCm == null || waistCm + hipsCm - neckCm <= 0) return null
    pct = 495 / (1.29579 - 0.35004 * Math.log10(waistCm + hipsCm - neckCm) + 0.221 * Math.log10(heightCm)) - 450
  }
  return Number.isFinite(pct) && pct > 2 && pct < 70 ? pct : null
}

function latestOf(list: Measurement[], key: MetricKey): number | undefined {
  for (let i = list.length - 1; i >= 0; i--) {
    const v = list[i][key]
    if (v != null) return v
  }
  return undefined
}

export function MeasurementsCard() {
  const s = useAppState()
  const units = s.profile.units
  const lu = lengthUnit(units)
  const sorted = useMemo(() => [...s.measurements].sort((a, b) => (a.date < b.date ? -1 : 1)), [s.measurements])

  const rows = useMemo(
    () =>
      METRICS.map((m) => {
        const pts = sorted.filter((e) => e[m.key] != null).map((e) => ({ date: e.date, v: m.length ? cmToDisplay(e[m.key] as number, units) : (e[m.key] as number) }))
        return { m, pts }
      }).filter((r) => r.pts.length),
    [sorted, units],
  )

  const hasEnteredFat = sorted.some((e) => e.bodyFatPct != null)
  const female = s.profile.sex === 'female'
  const estimate = hasEnteredFat
    ? null
    : navyBodyFat(s.profile.sex, s.profile.heightCm, latestOf(sorted, 'waistCm'), latestOf(sorted, 'neckCm'), latestOf(sorted, 'hipsCm'))
  const missingForEstimate = !hasEnteredFat && estimate == null && sorted.length > 0

  const add = () => openSheet(<MeasurementSheet />)

  return (
    <Card
      title="Measurements"
      right={
        sorted.length ? (
          <button className="link" onClick={add}>
            Add
          </button>
        ) : undefined
      }
    >
      {!sorted.length ? (
        <Empty
          title="Track more than the scale"
          sub="Your waist often keeps shrinking when the scale stalls. Measure every couple of weeks."
          action={
            <button className="btn primary" onClick={add}>
              Add measurements
            </button>
          }
        />
      ) : (
        <>
          {rows.map(({ m, pts }) => {
            const last = pts[pts.length - 1]
            const first = pts[0]
            const unit = m.length ? lu : '%'
            return (
              <div key={m.key} className="pg-metric">
                <div className="pg-metric-main">
                  <div className="row-title">{m.label}</div>
                  <div className="row-sub num">{pts.length > 1 ? `${signed(last.v - first.v)} ${unit} since ${formatShort(first.date)}` : `Logged ${formatShort(last.date)}`}</div>
                </div>
                <div className="pg-metric-spark">{pts.length > 1 && <Sparkline values={pts.map((p) => p.v)} height={30} />}</div>
                <div className="pg-metric-val num">
                  {last.v.toFixed(1)}
                  <span className="muted small"> {unit}</span>
                </div>
              </div>
            )
          })}
          {estimate != null && (
            <div className="pg-metric">
              <div className="pg-metric-main">
                <div className="row-title">Body fat (estimate)</div>
                <div className="row-sub">U.S. Navy tape method</div>
              </div>
              <div className="pg-metric-val num">
                {estimate.toFixed(1)}
                <span className="muted small"> %</span>
              </div>
            </div>
          )}
          {missingForEstimate && <div className="muted small pg-gap-top">Add your waist and neck{female ? ' and hips' : ''} to get a body fat estimate.</div>}
          <button className="link pg-more" onClick={() => openSheet(<MeasurementHistory />)}>
            All entries ({sorted.length})
          </button>
        </>
      )}
    </Card>
  )
}

function MeasurementHistory() {
  const s = useAppState()
  const units = s.profile.units
  const lu = lengthUnit(units)
  const list = [...s.measurements].sort((a, b) => (a.date < b.date ? 1 : -1))
  return (
    <SheetPage title="Measurements">
      {!list.length && <Empty title="No measurements yet" />}
      {list.length > 0 && (
        <Card>
          {list.map((e) => (
            <Row
              key={e.date}
              title={formatDay(e.date)}
              sub={METRICS.filter((m) => e[m.key] != null)
                .map((m) => `${m.label} ${m.length ? round1(cmToDisplay(e[m.key] as number, units)) + ' ' + lu : round1(e[m.key] as number) + '%'}`)
                .join(' · ')}
              onClick={() => openSheet(<MeasurementSheet date={e.date} />)}
            />
          ))}
        </Card>
      )}
    </SheetPage>
  )
}

function loadValues(list: Measurement[], date: string, units: 'metric' | 'imperial'): Partial<Record<MetricKey, number>> {
  const e = list.find((m) => m.date === date)
  const out: Partial<Record<MetricKey, number>> = {}
  if (!e) return out
  for (const m of METRICS) {
    const v = e[m.key]
    if (v != null) out[m.key] = round1(m.length ? cmToDisplay(v, units) : v)
  }
  return out
}

function MeasurementSheet(props: { date?: string }) {
  const s = useAppState()
  const units = s.profile.units
  const lu = lengthUnit(units)
  const [date, setDate] = useState(props.date ?? today())
  const [vals, setVals] = useState(() => loadValues(s.measurements, props.date ?? today(), units))
  const exists = s.measurements.some((m) => m.date === date)

  const changeDate = (d: string) => {
    setDate(d)
    setVals(loadValues(s.measurements, d, units))
  }

  const set = (key: MetricKey, v: number | undefined) => setVals((prev) => ({ ...prev, [key]: v }))

  const save = () => {
    const entry: Measurement = { date }
    let count = 0
    for (const m of METRICS) {
      const v = vals[m.key]
      if (v == null || !(v > 0)) continue
      if (!m.length && v >= 75) {
        toast('Body fat should be a percentage')
        return
      }
      entry[m.key] = m.length ? displayToCm(v, units) : v
      count++
    }
    if (!count) {
      toast('Enter at least one measurement')
      return
    }
    setState((st) => {
      st.measurements = st.measurements.filter((m) => m.date !== date)
      st.measurements.push(entry)
    })
    toast('Measurements saved')
    closeSheet()
  }

  const remove = () => {
    if (!confirmAction(`Delete the measurements from ${formatDay(date)}?`)) return
    setState((st) => {
      st.measurements = st.measurements.filter((m) => m.date !== date)
    })
    toast('Deleted')
    closeSheet()
  }

  return (
    <SheetPage
      title={exists ? 'Edit measurements' : 'Add measurements'}
      footer={
        <button className="btn primary block" onClick={save}>
          Save
        </button>
      }
    >
      <DateField label="Date" value={date} onChange={changeDate} />
      <div className="grid2">
        {METRICS.filter((m) => m.length).map((m) => (
          <NumberField key={`${date}-${m.key}`} label={m.label} value={vals[m.key]} onChange={(v) => set(m.key, v)} suffix={lu} />
        ))}
      </div>
      <NumberField key={`${date}-fat`} label="Body fat (if you know it)" value={vals.bodyFatPct} onChange={(v) => set('bodyFatPct', v)} suffix="%" />
      <div className="muted small">
        Measure with a soft tape, snug but not pressing. Waist at the navel, hips at the widest point, neck just below the Adam’s apple. Leave anything blank you didn’t measure.
      </div>
      {exists && (
        <button className="btn danger block pg-gap-top" onClick={remove}>
          Delete this entry
        </button>
      )}
    </SheetPage>
  )
}
