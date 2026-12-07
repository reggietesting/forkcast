import './insights.css'
import { useMemo, useState } from 'react'
import { useAppState } from '../../store'
import { addDays, formatDay, fromKey, range, weekStart } from '../../dates'
import { adaptiveTdee, kgToDisplay, loggingStreak, staticTdee, weekSummary, weightUnit } from '../../calc'
import { fmt } from '../../nutrients'
import { Card, Empty, Progress } from '../../ui/kit'
import { BarChart, Donut, Heatmap, type BarDatum, type HeatCell } from '../../ui/charts'
import { buildData, kcalOf, periodStats, recentLogged, streaks, type InsightData } from './data'
import { NutrientsCard } from './nutrients'

export default function InsightsTab() {
  const s = useAppState()
  const d = useMemo(() => buildData(s), [s])
  return (
    <div className="screen">
      <div className="screen-title">
        <h1>Insights</h1>
      </div>
      <WeekReportCard d={d} />
      <BudgetCard d={d} />
      <CaloriesCard d={d} />
      <MacroCard d={d} />
      <StreaksCard d={d} />
      <AdaptiveCard d={d} />
      <NutrientsCard d={d} />
    </div>
  )
}

function signedNum(n: number, digits = 0): string {
  const r = Number(n.toFixed(digits))
  if (r === 0) return '0'
  return `${r > 0 ? '+' : '−'}${fmt(Math.abs(r), digits)}`
}

function gradeTone(g: string): string {
  if (g === 'A' || g === 'B') return 'good'
  if (g === 'C') return 'warn'
  if (g === 'D' || g === 'F') return 'bad'
  return ''
}

function WeekReportCard(props: { d: InsightData }) {
  const d = props.d
  const s = d.s
  const units = s.profile.units
  const unit = weightUnit(units)
  const report = useMemo(() => {
    const ws = weekStart(d.today)
    const soFar = d.today > ws ? range(ws, addDays(d.today, -1)) : []
    const last = range(addDays(ws, -7), addDays(ws, -1))
    const before = range(addDays(ws, -14), addDays(ws, -8))
    const thisWeek = soFar.length > 0
    const main = periodStats(d, thisWeek ? soFar : last)
    const prev = periodStats(d, thisWeek ? last : before)
    return { main, prev, thisWeek, mainLabel: thisWeek ? 'This week' : 'Last week', prevLabel: thisWeek ? 'Last week' : 'Week before' }
  }, [d])
  const { main, prev } = report

  const highlights: string[] = []
  if (main.logged) {
    if (main.avgKcal != null && prev.avgKcal != null) {
      const diff = main.avgKcal - prev.avgKcal
      highlights.push(
        Math.abs(diff) < 25
          ? `Averaged ${fmt(main.avgKcal)} kcal, about the same as ${report.prevLabel.toLowerCase()}`
          : `Averaged ${fmt(main.avgKcal)} kcal, ${fmt(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than ${report.prevLabel.toLowerCase()}`,
      )
    } else {
      highlights.push(`Calories on target ${main.onTarget} of ${main.logged} logged ${main.logged === 1 ? 'day' : 'days'}`)
    }
    highlights.push(`Protein goal hit ${main.proteinHit} of ${main.logged} ${main.logged === 1 ? 'day' : 'days'}`)
    if (main.trendChange != null && Math.abs(main.trendChange) >= 0.05) {
      highlights.push(`Trend weight ${main.trendChange < 0 ? 'down' : 'up'} ${Math.abs(kgToDisplay(main.trendChange, units)).toFixed(1)} ${unit}`)
    } else {
      highlights.push(main.logged === main.days ? `Logged every day${report.thisWeek ? ' so far' : ''}` : `Logged ${main.logged} of ${main.days} days`)
    }
  }

  const rows: { label: string; a: string; b: string }[] = [
    { label: 'Avg calories', a: main.avgKcal != null ? fmt(main.avgKcal) : '–', b: prev.avgKcal != null ? fmt(prev.avgKcal) : '–' },
    { label: 'Avg protein', a: main.avgProtein != null ? `${fmt(main.avgProtein)} g` : '–', b: prev.avgProtein != null ? `${fmt(prev.avgProtein)} g` : '–' },
    { label: 'Days logged', a: `${main.logged}/${main.days}`, b: `${prev.logged}/${prev.days}` },
    { label: 'Calories within 10%', a: String(main.onTarget), b: String(prev.onTarget) },
    { label: 'Protein goal hit', a: String(main.proteinHit), b: String(prev.proteinHit) },
    {
      label: 'Trend weight',
      a: main.trendChange != null ? `${signedNum(kgToDisplay(main.trendChange, units), 1)} ${unit}` : '–',
      b: prev.trendChange != null ? `${signedNum(kgToDisplay(prev.trendChange, units), 1)} ${unit}` : '–',
    },
  ]

  const anyData = main.logged || prev.logged

  return (
    <Card className="hero" title="Weekly report" right={<span className="label-xs">{report.thisWeek ? `Mon – ${formatDay(addDays(d.today, -1))}` : 'Mon – Sun'}</span>}>
      {!anyData ? (
        <Empty title="Your report card shows up here" sub="Log your meals for a few days and you’ll get a grade, highlights and a week-over-week comparison." />
      ) : (
        <>
          <div className="in-report">
            <div className={`in-grade ${gradeTone(main.grade)}`} aria-label={`Grade ${main.grade}`}>
              <span className="in-grade-letter">{main.grade}</span>
            </div>
            <div className="in-report-side">
              <div className="label-xs">{report.mainLabel}</div>
              {main.score != null ? (
                <div className="in-score">
                  <strong>{main.score}</strong>
                  <span className="muted"> / 100</span>
                  {prev.score != null && (
                    <span className={`pill ${main.score >= prev.score ? 'good' : 'bad'} in-score-pill`}>
                      {main.score >= prev.score ? '▲' : '▼'} {Math.abs(main.score - prev.score)} vs {report.prevLabel.toLowerCase()}
                    </span>
                  )}
                </div>
              ) : (
                <div className="muted small">Nothing logged {report.thisWeek ? 'yet this week' : 'last week'}.</div>
              )}
              <ul className="in-highlights">
                {highlights.slice(0, 3).map((h, i) => (
                  <li key={h}>
                    <span className="idx">0{i + 1}</span>
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="in-table">
            <div className="in-th" />
            <div className="in-th">{report.mainLabel}</div>
            <div className="in-th">{report.prevLabel}</div>
            {rows.map((r) => (
              <div key={r.label} className="in-tr">
                <div className="in-td-label">{r.label}</div>
                <div className="in-td">{r.a}</div>
                <div className="in-td muted">{r.b}</div>
              </div>
            ))}
          </div>
          <div className="muted small in-gap-top">
            Score: days logged 40%, calories within 10% of target 40%, protein goal (90%+) 20%, counted on logged days.{report.thisWeek ? ' Today joins once it’s over.' : ''}
          </div>
        </>
      )}
    </Card>
  )
}

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function BudgetCard(props: { d: InsightData }) {
  const d = props.d
  const s = d.s
  const ws = useMemo(() => weekSummary(s, d.today), [d])
  const bars: BarDatum[] = ws.days.map((x, i) => ({
    label: DAY_LETTERS[i],
    value: x.kcal,
    target: x.target,
    title: formatDay(x.date),
    dim: x.date > d.today,
  }))
  const idx = Math.max(0, ws.days.findIndex((x) => x.date === d.today))
  const daysLeft = 7 - idx
  const eatenBefore = ws.days.slice(0, idx).reduce((a, x) => a + x.kcal, 0)
  const eatenToday = ws.days[idx]?.kcal ?? 0
  const perDay = (ws.budget - eatenBefore) / daysLeft
  const g = s.goals
  const banking = g.weeklyBudget && g.bankDays.length > 0 && g.bankDays.length < 7
  const bankNames = [...g.bankDays].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((n) => WEEKDAY_NAMES[n])
  const saveDays = 7 - g.bankDays.length
  const extra = g.bankDays.length ? Math.round((g.bankPerDay * saveDays) / g.bankDays.length) : 0

  return (
    <Card title="Weekly budget" right={<span className="label-xs">Mon – Sun</span>}>
      <div className="stat-grid in-gap">
        <div className="stat">
          <div className="stat-val">{fmt(ws.budget)}</div>
          <div className="stat-lbl">Budget</div>
        </div>
        <div className="stat">
          <div className="stat-val">{fmt(ws.consumed)}</div>
          <div className="stat-lbl">Eaten</div>
        </div>
        <div className="stat">
          <div className={`stat-val ${ws.remaining < 0 ? 'in-bad' : ''}`}>{fmt(Math.abs(ws.remaining))}</div>
          <div className="stat-lbl">{ws.remaining < 0 ? 'Over' : 'Left'}</div>
        </div>
      </div>
      <BarChart bars={bars} unit="kcal" height={150} />
      <div className="notice in-allow">
        {perDay > 0 ? (
          <>
            <div>
              You can average about <strong className="num">{fmt(perDay)} kcal</strong> a day for the rest of the week
              {daysLeft > 1 ? ` (${daysLeft} days, today included).` : ' (just today left).'}
            </div>
            {eatenToday > 0 && (
              <div className="muted small">
                {perDay - eatenToday >= 0 ? `That leaves ${fmt(perDay - eatenToday)} kcal for today.` : `Today is ${fmt(eatenToday - perDay)} kcal past that pace.`}
              </div>
            )}
          </>
        ) : (
          <div>You’ve used this week’s budget. No need to make it up: just eat at your normal targets and start fresh on Monday.</div>
        )}
      </div>
      <div className="muted small in-gap-top">
        {banking
          ? `Calorie banking is on: you eat ${fmt(g.bankPerDay)} kcal less on the other ${saveDays} ${saveDays === 1 ? 'day' : 'days'} and get about ${fmt(extra)} extra on ${bankNames.join(' and ')}. The weekly total stays the same.`
          : g.weeklyBudget
            ? 'Weekly budget is on, but no bank days are picked. Choose them in More → Goals.'
            : 'Your budget is your seven daily targets added up. Turn on calorie banking in More → Goals to save some for the weekend.'}
      </div>
    </Card>
  )
}

function CaloriesCard(props: { d: InsightData }) {
  const d = props.d
  const [n, setN] = useState(14)
  const view = useMemo(() => {
    const dates = range(addDays(d.today, -(n - 1)), d.today)
    const bars: BarDatum[] = dates.map((date) => ({
      label: n <= 14 ? DAY_LETTERS[(fromKey(date).getDay() + 6) % 7] : String(fromKey(date).getDate()),
      value: kcalOf(d, date),
      target: d.target(date).kcal,
      title: formatDay(date),
    }))
    const done = dates.filter((x) => x < d.today && d.intake.has(x))
    const avg = done.length ? done.reduce((a, x) => a + kcalOf(d, x), 0) / done.length : null
    const avgTarget = done.length ? done.reduce((a, x) => a + d.target(x).kcal, 0) / done.length : null
    const within = done.filter((x) => Math.abs(kcalOf(d, x) / Math.max(1, d.target(x).kcal) - 1) <= 0.1).length
    return { bars, done: done.length, avg, avgTarget, within, any: dates.some((x) => d.intake.has(x)) }
  }, [d, n])

  return (
    <Card title="Calories">
      <div className="chips in-gap-sm">
        {[14, 30].map((x) => (
          <button key={x} className={`chip ${n === x ? 'on' : ''}`} onClick={() => setN(x)}>
            {x} days
          </button>
        ))}
      </div>
      {!view.any ? (
        <Empty title="No meals logged in this stretch" sub="Each day’s calories and target show up here once you start logging." />
      ) : (
        <>
          {view.avg != null && view.avgTarget != null && (
            <div className="in-avg">
              <div>
                <div className="label-xs">Daily average</div>
                <div className="in-avg-val">
                  {fmt(view.avg)} <span className="in-avg-unit">kcal</span>
                </div>
              </div>
              <div className="in-avg-side small">
                <div className="num">
                  Target avg <strong>{fmt(view.avgTarget)}</strong>
                </div>
                <div className="muted num">
                  {view.within} of {view.done} days within 10%
                </div>
              </div>
            </div>
          )}
          <BarChart bars={view.bars} unit="kcal" height={170} />
          <div className="muted small in-gap-top">
            Average covers {view.done} logged {view.done === 1 ? 'day' : 'days'}, not counting today. Tap a bar for that day’s numbers.
          </div>
        </>
      )}
    </Card>
  )
}

function MacroCard(props: { d: InsightData }) {
  const d = props.d
  const view = useMemo(() => {
    const recent = recentLogged(d)
    const n = recent.dates.length
    if (!n) return null
    let p = 0
    let c = 0
    let f = 0
    for (const date of recent.dates) {
      const x = d.intake.get(date)
      p += x?.protein ?? 0
      c += x?.carbs ?? 0
      f += x?.fat ?? 0
    }
    p /= n
    c /= n
    f /= n
    const kcal = p * 4 + c * 4 + f * 9
    const t = d.target(d.today)
    const tk = t.protein * 4 + t.carbs * 4 + t.fat * 9
    return { recent, p, c, f, kcal, t, tk }
  }, [d])

  if (!view || view.kcal <= 0) {
    return (
      <Card title="Macro split">
        <Empty title="No macros to split yet" sub="Once you log meals, you’ll see where your calories come from compared with your targets." />
      </Card>
    )
  }

  const items = [
    { label: 'Protein', color: 'var(--protein)', g: view.p, kcal: view.p * 4, tg: view.t.protein, tkcal: view.t.protein * 4 },
    { label: 'Carbs', color: 'var(--carbs)', g: view.c, kcal: view.c * 4, tg: view.t.carbs, tkcal: view.t.carbs * 4 },
    { label: 'Fat', color: 'var(--fat)', g: view.f, kcal: view.f * 9, tg: view.t.fat, tkcal: view.t.fat * 9 },
  ].map((x) => ({ ...x, pct: Math.round((x.kcal / view.kcal) * 100), tpct: view.tk > 0 ? Math.round((x.tkcal / view.tk) * 100) : 0 }))
  const worst = [...items].sort((a, b) => Math.abs(b.pct - b.tpct) - Math.abs(a.pct - a.tpct))[0]
  const days = view.recent.dates.length

  return (
    <Card title="Macro split" right={<span className="label-xs">{view.recent.withToday ? 'Today so far' : `Last 7 days · ${days} logged`}</span>}>
      <div className="in-macro">
        <Donut parts={items.map((x) => ({ value: x.kcal, color: x.color, label: x.label }))} size={132} stroke={16}>
          <div className="in-donut-val">{fmt(view.kcal)}</div>
          <div className="label-xs">kcal/day</div>
        </Donut>
        <div className="in-macro-list">
          <div className="in-macro-row in-macro-head">
            <span />
            <span>You</span>
            <span>Target</span>
          </div>
          {items.map((x) => (
            <div key={x.label} className="in-macro-row">
              <span className="in-macro-name">
                <span className="dot" style={{ background: x.color }} />
                {x.label}
              </span>
              <span className="in-macro-pct">
                <strong>{x.pct}%</strong>
                <span className="muted in-macro-g">{fmt(x.g)} g</span>
              </span>
              <span className="in-macro-pct muted">
                {x.tpct}%<span className="in-macro-g">{fmt(x.tg)} g</span>
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="muted small in-gap-top">
        {Math.abs(worst.pct - worst.tpct) <= 3
          ? 'Your split is right where your targets put it.'
          : `${worst.label} is ${Math.abs(worst.pct - worst.tpct)} points ${worst.pct > worst.tpct ? 'above' : 'below'} your target share of calories.`}{' '}
        Tap the ring for each share.
      </div>
    </Card>
  )
}

function StreaksCard(props: { d: InsightData }) {
  const d = props.d
  const current = useMemo(() => loggingStreak(d.s), [d])
  const st = useMemo(() => streaks(d), [d])
  const cells = useMemo<HeatCell[]>(() => {
    const start = addDays(weekStart(d.today), -15 * 7)
    return range(start, d.today).map((date) => {
      const n = d.intake.get(date)
      if (!n) return { date, level: 0, title: 'Nothing logged' }
      const kcal = n.kcal ?? 0
      const target = d.target(date).kcal
      const off = target > 0 ? Math.abs(kcal / target - 1) : 1
      const level: HeatCell['level'] = off <= 0.1 ? 3 : off <= 0.2 ? 2 : 1
      return { date, level, title: `${fmt(kcal)} of ${fmt(target)} kcal` }
    })
  }, [d])

  return (
    <Card title="Streaks">
      <div className="stat-grid in-gap">
        <div className="stat in-streak-now">
          <div className="stat-val">{current}</div>
          <div className="stat-lbl">Current streak</div>
        </div>
        <div className="stat">
          <div className="stat-val">{st.longest}</div>
          <div className="stat-lbl">Longest ever</div>
        </div>
        <div className="stat">
          <div className="stat-val">{st.total}</div>
          <div className="stat-lbl">Days logged</div>
        </div>
      </div>
      <Heatmap cells={cells} weeks={16} legend={['Not logged', 'Off by 20%+', 'Within 20%', 'Within 10%']} />
      <div className="muted small in-gap-top">
        {current >= 2 ? `${current} days in a row. Keep it going!` : st.total ? 'Log something today to start a new streak.' : 'Every logged day fills in a square.'} Tap a square for that day.
      </div>
    </Card>
  )
}

function AdaptiveCard(props: { d: InsightData }) {
  const d = props.d
  const s = d.s
  const units = s.profile.units
  const unit = weightUnit(units)
  const a = useMemo(() => adaptiveTdee(s), [d])
  const formula = useMemo(() => staticTdee(s), [d])
  const need = useMemo(() => {
    const end = addDays(d.today, -1)
    const days = range(addDays(end, -27), end)
    return { complete: days.filter((x) => kcalOf(d, x) >= 800).length, weighDays: d.series.length }
  }, [d])

  if (!a) {
    return (
      <Card title="Adaptive target">
        <div className="in-adapt-lead">Forkcast can learn what you really burn from your weight trend and what you eat. It needs a bit more data first:</div>
        <Need label="Fully logged days (800+ kcal) in the last 4 weeks" value={need.complete} max={10} />
        <Need label="Days of weigh-in history" value={need.weighDays} max={10} />
        <div className="muted small in-gap-top">
          Until then your targets use the standard formula: about <strong className="num">{fmt(formula)} kcal</strong> a day for maintenance.
          {s.goals.adaptive ? ' Adaptive targets are on and will kick in automatically.' : ' Adaptive targets are off; you can turn them on in More → Goals.'}
        </div>
      </Card>
    )
  }

  const diff = a.tdee - formula
  return (
    <Card
      title="Adaptive target"
      right={<span className={`pill ${s.goals.adaptive ? 'good' : ''}`}>{s.goals.adaptive ? 'In use' : 'Off'}</span>}
    >
      <div className="in-adapt-hero">
        <span className="in-adapt-num">{fmt(a.tdee)}</span>
        <span className="muted"> kcal/day maintenance</span>
      </div>
      <div className="in-adapt-lead">
        Your weight trend and what you ate say you burn about <strong>{fmt(a.tdee)} kcal</strong> a day
        {Math.abs(diff) >= 50 ? `, ${fmt(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than the formula guesses.` : ', close to what the formula guesses.'}
      </div>
      <div className="in-conf">
        <div className="in-conf-top small">
          <span>Confidence</span>
          <strong>{Math.round(a.confidence * 100)}%</strong>
        </div>
        <Progress value={a.confidence} max={1} color="var(--good)" />
      </div>
      <div className="stat-grid in-gap-top">
        <div className="stat">
          <div className="stat-val">
            {a.completeDays}
            <span className="in-stat-of">/{a.windowDays}</span>
          </div>
          <div className="stat-lbl">Complete days</div>
        </div>
        <div className="stat">
          <div className="stat-val">{fmt(a.avgIntake)}</div>
          <div className="stat-lbl">Avg intake</div>
        </div>
        <div className="stat">
          <div className="stat-val">
            {signedNum(kgToDisplay(a.trendChangeKg, units), 1)}
            <span className="in-stat-of"> {unit}</span>
          </div>
          <div className="stat-lbl">Trend change</div>
        </div>
        <div className="stat">
          <div className="stat-val">{fmt(a.observed)}</div>
          <div className="stat-lbl">Measured</div>
        </div>
        <div className="stat">
          <div className="stat-val">{fmt(formula)}</div>
          <div className="stat-lbl">Formula</div>
        </div>
        <div className="stat">
          <div className="stat-val">{fmt(a.tdee)}</div>
          <div className="stat-lbl">Blended</div>
        </div>
      </div>
      <div className="muted small in-gap-top">
        Measured is what you ate minus the energy in your trend change over the last 4 weeks. It’s blended with the formula, leaning on the measurement more as you log more complete days (fully trusted at 21).{' '}
        {s.goals.adaptive ? 'Your daily target uses this estimate.' : 'Adaptive targets are off, so your target still uses the formula. Turn them on in More → Goals.'}
      </div>
    </Card>
  )
}

function Need(props: { label: string; value: number; max: number }) {
  const done = props.value >= props.max
  return (
    <div className="in-need">
      <div className="in-need-top small">
        <span>{props.label}</span>
        <span className="in-need-num">
          <strong>{Math.min(props.value, props.max)}</strong>
          <span className="muted"> / {props.max}</span>
          {done && <span className="pill good in-need-pill">Done</span>}
        </span>
      </div>
      <Progress value={props.value} max={props.max} color={done ? 'var(--good)' : 'var(--accent)'} />
    </div>
  )
}

