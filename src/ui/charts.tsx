import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { addDays, daysBetween, fromKey, today, weekStart } from '../dates'
import { fmt } from '../nutrients'

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(Math.round(el.clientWidth))
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width)
      setWidth((prev) => (prev === w ? prev : w))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

function useDismiss(ref: RefObject<HTMLDivElement | null>, active: boolean, clear: () => void) {
  useEffect(() => {
    if (!active) return
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) clear()
    }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [active])
}

function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count)
  if (!(raw > 0)) return 1
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const n = raw / mag
  const unit = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10
  return unit * mag
}

function smoothPath(pts: [number, number][]): string {
  const n = pts.length
  if (!n) return ''
  if (n === 1) return `M${pts[0][0]},${pts[0][1]}`
  if (n === 2) return `M${pts[0][0]},${pts[0][1]}L${pts[1][0]},${pts[1][1]}`
  const m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0]
    m.push(dx ? (pts[i + 1][1] - pts[i][1]) / dx : 0)
  }
  const t: number[] = [m[0]]
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2)
  t.push(m[n - 2])
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0
      t[i + 1] = 0
      continue
    }
    const a = t[i] / m[i]
    const b = t[i + 1] / m[i]
    const s = a * a + b * b
    if (s > 9) {
      const k = 3 / Math.sqrt(s)
      t[i] = k * a * m[i]
      t[i + 1] = k * b * m[i]
    }
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    const h = (x1 - x0) / 3
    d += `C${(x0 + h).toFixed(1)},${(y0 + t[i] * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - t[i + 1] * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`
  }
  return d
}

function barPath(x: number, base: number, w: number, h: number): string {
  const r = Math.min(4, w / 2, h)
  const top = base - h
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z`
}

const tipStyle: CSSProperties = {
  position: 'absolute',
  width: 156,
  background: 'var(--surface2)',
  color: 'var(--text)',
  borderRadius: 10,
  padding: '7px 10px',
  fontSize: 12,
  lineHeight: 1.4,
  boxShadow: '0 6px 18px rgba(0, 0, 0, 0.28)',
  pointerEvents: 'none',
  zIndex: 3,
}

function Tip(props: { x: number; width: number; top?: number; children: ReactNode }) {
  const left = Math.max(0, Math.min(props.width - 156, props.x - 78))
  return <div style={{ ...tipStyle, left, top: props.top ?? 0 }}>{props.children}</div>
}

function TipRow(props: { mark: ReactNode; value: ReactNode; label?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      {props.mark}
      <strong className="num" style={{ fontWeight: 700 }}>
        {props.value}
      </strong>
      {props.label && <span style={{ color: 'var(--muted)' }}>{props.label}</span>}
    </div>
  )
}

function LineKey(props: { color: string; dashed?: boolean }) {
  return (
    <svg width={14} height={8} style={{ flexShrink: 0 }}>
      <line x1={1} y1={4} x2={13} y2={4} style={{ stroke: props.color }} strokeWidth={2} strokeLinecap="round" strokeDasharray={props.dashed ? '3 3' : undefined} />
    </svg>
  )
}

function DotKey(props: { color: string }) {
  return (
    <svg width={10} height={10} style={{ flexShrink: 0 }}>
      <circle cx={5} cy={5} r={4} style={{ fill: props.color }} />
    </svg>
  )
}

function RectKey(props: { color: string }) {
  return <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: props.color, flexShrink: 0 }} />
}

const legendStyle: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontSize: 12, color: 'var(--muted)', marginTop: 8 }

function LegendItem(props: { mark: ReactNode; children: ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      {props.mark}
      {props.children}
    </span>
  )
}

function longDate(key: string): string {
  return fromKey(key).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

function axisDate(key: string, spanDays: number): string {
  const d = fromKey(key)
  if (spanDays > 300) return d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' })
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export type LinePoint = { x: string; y?: number; trend?: number }

export function LineChart(props: {
  points: LinePoint[]
  goal?: number
  height?: number
  unit: string
  formatY?: (v: number) => string
  labels?: { y?: string; trend?: string; goal?: string }
}) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState<number | null>(null)
  useDismiss(ref, active != null, () => setActive(null))
  const height = props.height ?? 200
  const f = props.formatY ?? ((v: number) => v.toFixed(1))
  const labels = { y: 'Scale', trend: 'Trend', goal: 'Goal', ...props.labels }
  const pts = props.points
  const goal = props.goal

  const geo = useMemo(() => {
    if (!pts.length) return null
    const first = pts[0].x
    const xs = pts.map((p) => daysBetween(first, p.x))
    const vals: number[] = []
    let hasY = false
    let hasTrend = false
    for (const p of pts) {
      if (p.y != null) {
        vals.push(p.y)
        hasY = true
      }
      if (p.trend != null) {
        vals.push(p.trend)
        hasTrend = true
      }
    }
    if (!vals.length) return null
    let lo = Math.min(...vals)
    let hi = Math.max(...vals)
    let goalIn = false
    if (goal != null) {
      const reach = Math.max(hi - lo, Math.abs(hi + lo) * 0.015)
      if (goal >= lo - reach && goal <= hi + reach) {
        lo = Math.min(lo, goal)
        hi = Math.max(hi, goal)
        goalIn = true
      }
    }
    if (hi - lo < 1) {
      const mid = (hi + lo) / 2
      lo = mid - 0.5
      hi = mid + 0.5
    }
    const step = niceStep(hi - lo, 3)
    const yMin = Math.floor(lo / step) * step
    const yMax = Math.ceil(hi / step) * step
    const ticks: number[] = []
    for (let t = yMin; t <= yMax + step / 2; t += step) ticks.push(Math.round(t * 1000) / 1000)
    return { xs, span: Math.max(1, xs[xs.length - 1]), yMin, yMax, ticks, goalIn, hasY, hasTrend, yCount: vals.length }
  }, [pts, goal])

  const padL = 4
  const padR = 44
  const padT = 12
  const padB = 24
  const plotW = Math.max(10, width - padL - padR)
  const plotH = height - padT - padB
  const X = (i: number) => (geo && pts.length > 1 ? padL + (geo.xs[i] / geo.span) * plotW : padL + plotW / 2)
  const Y = (v: number) => (geo ? padT + ((geo.yMax - v) / (geo.yMax - geo.yMin || 1)) * plotH : 0)

  const trendPath = useMemo(() => {
    if (!geo || !width) return ''
    const list: [number, number][] = []
    pts.forEach((p, i) => {
      if (p.trend != null) list.push([X(i), Y(p.trend)])
    })
    return smoothPath(list)
  }, [geo, width, height])

  const pick = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!geo) return
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    let best = 0
    let bestD = Infinity
    for (let i = 0; i < pts.length; i++) {
      const d = Math.abs(X(i) - px)
      if (d < bestD) {
        bestD = d
        best = i
      }
    }
    setActive(best)
  }

  if (!geo) return <div ref={ref} style={{ height }} />

  const yDots = pts.reduce((a, p) => a + (p.y != null ? 1 : 0), 0)
  const r = yDots > 120 ? 2 : yDots > 45 ? 3 : 4
  const ring = r > 2 ? 2 : 1
  const mid = Math.floor((pts.length - 1) / 2)
  const spanDays = geo.span
  const ap = active != null ? pts[active] : null

  return (
    <div>
      <div ref={ref} style={{ position: 'relative', height }}>
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={`${labels.trend} chart from ${longDate(pts[0].x)} to ${longDate(pts[pts.length - 1].x)}`}
            style={{ display: 'block', touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none' }}
            onPointerDown={pick}
            onPointerMove={(e) => {
              if (e.pointerType === 'mouse' || e.buttons) pick(e)
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') setActive(null)
            }}
            onPointerCancel={() => setActive(null)}
          >
            {geo.ticks.map((t) => (
              <g key={t}>
                <line x1={padL} x2={padL + plotW} y1={Y(t)} y2={Y(t)} style={{ stroke: 'var(--line)' }} strokeWidth={1} />
                <text x={padL + plotW + 8} y={Y(t) + 4} className="num" style={{ fill: 'var(--muted)', fontSize: 11 }}>
                  {f(t)}
                </text>
              </g>
            ))}
            {goal != null && geo.goalIn && (
              <g>
                <line x1={padL} x2={padL + plotW} y1={Y(goal)} y2={Y(goal)} style={{ stroke: 'var(--text)', opacity: 0.5 }} strokeWidth={1.5} strokeDasharray="5 5" />
                <text x={padL + 2} y={Y(goal) - 5} style={{ fill: 'var(--muted)', fontSize: 11, fontWeight: 600 }}>
                  {labels.goal}
                </text>
              </g>
            )}
            {pts.map((p, i) =>
              p.y != null ? <circle key={p.x} cx={X(i)} cy={Y(p.y)} r={r} style={{ fill: 'var(--muted)', stroke: 'var(--surface)' }} strokeWidth={ring} /> : null,
            )}
            {trendPath && <path d={trendPath} fill="none" style={{ stroke: 'var(--accent)' }} strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" />}
            {ap && active != null && (
              <g>
                <line x1={X(active)} x2={X(active)} y1={padT - 4} y2={padT + plotH} style={{ stroke: 'var(--muted)' }} strokeWidth={1} />
                {ap.y != null && <circle cx={X(active)} cy={Y(ap.y)} r={5} style={{ fill: 'var(--text)', stroke: 'var(--surface)' }} strokeWidth={2} />}
                {ap.trend != null && <circle cx={X(active)} cy={Y(ap.trend)} r={5} style={{ fill: 'var(--accent)', stroke: 'var(--surface)' }} strokeWidth={2} />}
              </g>
            )}
            <text x={padL} y={height - 6} style={{ fill: 'var(--muted)', fontSize: 11 }}>
              {axisDate(pts[0].x, spanDays)}
            </text>
            {pts.length > 2 && plotW > 200 && (
              <text x={X(mid)} y={height - 6} textAnchor="middle" style={{ fill: 'var(--muted)', fontSize: 11 }}>
                {axisDate(pts[mid].x, spanDays)}
              </text>
            )}
            {pts.length > 1 && (
              <text x={padL + plotW} y={height - 6} textAnchor="end" style={{ fill: 'var(--muted)', fontSize: 11 }}>
                {axisDate(pts[pts.length - 1].x, spanDays)}
              </text>
            )}
          </svg>
        )}
        {ap && active != null && (
          <Tip x={X(active)} width={width} top={-6}>
            <div style={{ color: 'var(--muted)', marginBottom: 2 }}>{longDate(ap.x)}</div>
            {ap.trend != null && <TipRow mark={<LineKey color="var(--accent)" />} value={`${f(ap.trend)} ${props.unit}`} label={labels.trend} />}
            {ap.y != null ? (
              <TipRow mark={<DotKey color="var(--muted)" />} value={`${f(ap.y)} ${props.unit}`} label={labels.y} />
            ) : (
              geo.hasY && <div style={{ color: 'var(--muted)' }}>No weigh-in</div>
            )}
          </Tip>
        )}
      </div>
      {(geo.hasY && geo.hasTrend) || goal != null ? (
        <div style={legendStyle}>
          {geo.hasY && <LegendItem mark={<DotKey color="var(--muted)" />}>{labels.y}</LegendItem>}
          {geo.hasTrend && <LegendItem mark={<LineKey color="var(--accent)" />}>{labels.trend}</LegendItem>}
          {goal != null && (
            <LegendItem mark={<LineKey color="var(--muted)" dashed />}>
              {labels.goal} {f(goal)} {props.unit}
              {!geo.goalIn && (goal < geo.yMin ? ' (below this view)' : ' (above this view)')}
            </LegendItem>
          )}
        </div>
      ) : null}
    </div>
  )
}

export type BarDatum = { label: string; value: number; target?: number; title?: string; dim?: boolean }

function barColor(b: BarDatum): string {
  if (!b.value) return 'var(--track)'
  if (b.target == null || b.target <= 0) return 'var(--accent)'
  const ratio = b.value / b.target
  if (ratio > 1.1) return 'var(--warn)'
  if (ratio < 0.9) return 'var(--muted)'
  return 'var(--good)'
}

export function BarChart(props: { bars: BarDatum[]; height?: number; unit: string; legend?: boolean }) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState<number | null>(null)
  useDismiss(ref, active != null, () => setActive(null))
  const height = props.height ?? 170
  const bars = props.bars
  const n = bars.length
  const padR = 40
  const padT = 10
  const padB = 22
  const plotW = Math.max(10, width - padR)
  const plotH = height - padT - padB
  const base = padT + plotH

  const scale = useMemo(() => {
    let max = 0
    for (const b of bars) max = Math.max(max, b.value, b.target ?? 0)
    if (max <= 0) max = 100
    const step = niceStep(max, 3)
    const yMax = max * 1.12
    const ticks: number[] = []
    for (let t = 0; t <= yMax; t += step) ticks.push(t)
    return { yMax, ticks }
  }, [bars])

  const Y = (v: number) => base - (v / scale.yMax) * plotH
  const slot = n ? plotW / n : plotW
  const bw = Math.max(3, Math.min(24, slot * 0.62))
  const every = n <= 16 ? 1 : Math.ceil(n / 8)
  const hasTargets = bars.some((b) => b.target != null)
  const ab = active != null ? bars[active] : null

  return (
    <div>
      <div ref={ref} style={{ position: 'relative', height }}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={`Bar chart of ${n} values in ${props.unit}`} style={{ display: 'block', userSelect: 'none', WebkitUserSelect: 'none' }}>
            {scale.ticks.map((t) => (
              <g key={t}>
                <line x1={0} x2={plotW} y1={Y(t)} y2={Y(t)} style={{ stroke: t === 0 ? 'var(--track)' : 'var(--line)' }} strokeWidth={1} />
                <text x={plotW + 8} y={Y(t) + 4} className="num" style={{ fill: 'var(--muted)', fontSize: 11 }}>
                  {t >= 10000 ? `${fmt(t / 1000)}K` : fmt(t)}
                </text>
              </g>
            ))}
            {bars.map((b, i) => {
              const x = i * slot + (slot - bw) / 2
              const faded = active != null && active !== i
              const h = b.value > 0 ? Math.max(2, base - Y(b.value)) : 3
              return (
                <g key={i} style={{ opacity: faded ? 0.45 : 1, transition: 'opacity 150ms' }}>
                  {!b.dim && <path d={barPath(x, base, bw, h)} style={{ fill: barColor(b) }} />}
                  {b.target != null && b.target > 0 && (
                    <line
                      x1={x - 3}
                      x2={x + bw + 3}
                      y1={Y(b.target)}
                      y2={Y(b.target)}
                      style={{ stroke: 'var(--text)', opacity: b.dim ? 0.3 : 0.6 }}
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                  )}
                  {(i % every === (n - 1) % every || n <= 16) && (
                    <text x={x + bw / 2} y={height - 6} textAnchor="middle" style={{ fill: active === i ? 'var(--text)' : 'var(--muted)', fontSize: 11, fontWeight: active === i ? 700 : 400 }}>
                      {b.label}
                    </text>
                  )}
                  <rect
                    x={i * slot}
                    y={0}
                    width={slot}
                    height={height}
                    fill="transparent"
                    onPointerDown={() => setActive(i)}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setActive(i)
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType === 'mouse') setActive(null)
                    }}
                  />
                </g>
              )
            })}
          </svg>
        )}
        {ab && active != null && (
          <Tip x={active * slot + slot / 2} width={width} top={-8}>
            <div style={{ color: 'var(--muted)', marginBottom: 2 }}>{ab.title ?? ab.label}</div>
            {ab.dim && !ab.value ? (
              <div style={{ color: 'var(--muted)' }}>Still to come</div>
            ) : ab.value ? (
              <TipRow mark={<RectKey color={barColor(ab)} />} value={`${fmt(ab.value)} ${props.unit}`} />
            ) : (
              <div style={{ color: 'var(--muted)' }}>Nothing logged</div>
            )}
            {ab.target != null && ab.target > 0 && (
              <div className="num" style={{ color: 'var(--muted)' }}>
                Target {fmt(ab.target)}
                {ab.value > 0 && ` · ${ab.value >= ab.target ? `${fmt(ab.value - ab.target)} over` : `${fmt(ab.target - ab.value)} under`}`}
              </div>
            )}
          </Tip>
        )}
      </div>
      {hasTargets && props.legend !== false && (
        <div style={legendStyle}>
          <LegendItem mark={<RectKey color="var(--good)" />}>Within 10%</LegendItem>
          <LegendItem mark={<RectKey color="var(--warn)" />}>Over</LegendItem>
          <LegendItem mark={<RectKey color="var(--muted)" />}>Under</LegendItem>
          <LegendItem mark={<LineKey color="var(--text)" />}>Target</LegendItem>
        </div>
      )}
    </div>
  )
}

export type HeatCell = { date: string; level: 0 | 1 | 2 | 3; title?: string }

const heatFill = [
  'var(--track)',
  'color-mix(in srgb, var(--good) 28%, var(--track))',
  'color-mix(in srgb, var(--good) 60%, var(--track))',
  'var(--good)',
]

export function Heatmap(props: { cells: HeatCell[]; weeks: number; legend?: string[] }) {
  const [ref, width] = useWidth()
  const [active, setActive] = useState<string | null>(null)
  useDismiss(ref, active != null, () => setActive(null))
  const byDate = useMemo(() => new Map(props.cells.map((c) => [c.date, c])), [props.cells])
  const end = useMemo(() => props.cells.reduce((a, c) => (c.date > a ? c.date : a), today()), [props.cells])
  const weeks = props.weeks
  const start = addDays(weekStart(end), -(weeks - 1) * 7)
  const labelW = 18
  const gap = 3
  const top = 16
  const cell = Math.max(6, Math.min(20, Math.floor((width - labelW - (weeks - 1) * gap) / weeks)))
  const gridW = weeks * cell + (weeks - 1) * gap
  const height = top + 7 * cell + 6 * gap
  const t = today()

  const svgW = Math.min(width, labelW + gridW)
  const months: { x: number; text: string }[] = []
  let lastMonth = -1
  let lastX = -100
  for (let c = 0; c < weeks; c++) {
    const d = fromKey(addDays(start, c * 7))
    if (d.getMonth() !== lastMonth) {
      const x = Math.min(labelW + c * (cell + gap), svgW - 26)
      if (x - lastX >= 30 && (c > 0 || d.getDate() <= 7)) {
        months.push({ x, text: d.toLocaleDateString(undefined, { month: 'short' }) })
        lastX = x
      }
      lastMonth = d.getMonth()
    }
  }

  const ac = active ? byDate.get(active) : undefined
  let tipX = 0
  let tipY = 0
  if (active) {
    const off = daysBetween(start, active)
    tipX = labelW + Math.floor(off / 7) * (cell + gap) + cell / 2
    tipY = top + (off % 7) * (cell + gap) + cell + 6
  }

  return (
    <div>
      <div ref={ref} style={{ position: 'relative', height }}>
        {width > 0 && (
          <svg width={svgW} height={height} role="img" aria-label={`Calendar of the last ${weeks} weeks`} style={{ display: 'block', userSelect: 'none', WebkitUserSelect: 'none' }}>
            {months.map((m) => (
              <text key={m.x} x={m.x} y={11} style={{ fill: 'var(--muted)', fontSize: 11 }}>
                {m.text}
              </text>
            ))}
            {['M', '', 'W', '', 'F', '', ''].map((l, r) =>
              l ? (
                <text key={r} x={0} y={top + r * (cell + gap) + cell / 2 + 4} style={{ fill: 'var(--muted)', fontSize: 10 }}>
                  {l}
                </text>
              ) : null,
            )}
            {Array.from({ length: weeks * 7 }).map((_, i) => {
              const c = Math.floor(i / 7)
              const r = i % 7
              const date = addDays(start, i)
              if (date > end) return null
              const data = byDate.get(date)
              const x = labelW + c * (cell + gap)
              const y = top + r * (cell + gap)
              return (
                <rect
                  key={date}
                  x={x}
                  y={y}
                  width={cell}
                  height={cell}
                  rx={Math.min(4, cell / 4)}
                  style={{
                    fill: heatFill[data?.level ?? 0],
                    stroke: active === date ? 'var(--text)' : date === t ? 'var(--muted)' : 'none',
                  }}
                  strokeWidth={1.5}
                  onPointerDown={() => setActive(date)}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') setActive(date)
                  }}
                  onPointerLeave={(e) => {
                    if (e.pointerType === 'mouse') setActive(null)
                  }}
                />
              )
            })}
          </svg>
        )}
        {active && (
          <Tip x={tipX} width={svgW} top={Math.min(tipY, height - 10)}>
            <div style={{ color: 'var(--muted)' }}>{longDate(active)}</div>
            <div style={{ fontWeight: 700 }}>{ac?.title ?? 'Nothing logged'}</div>
          </Tip>
        )}
      </div>
      {props.legend && (
        <div style={legendStyle}>
          {props.legend.map((l, i) => (
            <LegendItem key={l} mark={<RectKey color={heatFill[i]} />}>
              {l}
            </LegendItem>
          ))}
        </div>
      )}
    </div>
  )
}

export function Sparkline(props: { values: number[]; height?: number; color?: string }) {
  const [ref, width] = useWidth()
  const height = props.height ?? 32
  const vals = props.values
  const color = props.color ?? 'var(--accent)'
  let path = ''
  let last: [number, number] | null = null
  if (width > 0 && vals.length) {
    const lo = Math.min(...vals)
    const hi = Math.max(...vals)
    const span = hi - lo || 1
    const pts: [number, number][] = vals.map((v, i) => [4 + (vals.length > 1 ? (i / (vals.length - 1)) * (width - 8) : (width - 8) / 2), 4 + (1 - (v - lo) / span) * (height - 8)])
    if (hi === lo) pts.forEach((p) => (p[1] = height / 2))
    path = smoothPath(pts)
    last = pts[pts.length - 1]
  }
  return (
    <div ref={ref} style={{ height, width: '100%' }}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true" style={{ display: 'block' }}>
          {vals.length > 1 && <path d={path} fill="none" style={{ stroke: color }} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
          {last && <circle cx={last[0]} cy={last[1]} r={3.5} style={{ fill: color, stroke: 'var(--surface)' }} strokeWidth={2} />}
        </svg>
      )}
    </div>
  )
}

export type DonutPart = { value: number; color: string; label: string }

export function Donut(props: { parts: DonutPart[]; size?: number; stroke?: number; children?: ReactNode }) {
  const size = props.size ?? 140
  const stroke = props.stroke ?? 16
  const [active, setActive] = useState<number | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, active != null, () => setActive(null))
  const total = props.parts.reduce((a, p) => a + Math.max(0, p.value), 0)
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const visible = props.parts.filter((p) => p.value > 0).length
  const gapLen = visible > 1 ? 2.5 : 0
  let acc = 0
  const ap = active != null ? props.parts[active] : null
  return (
    <div ref={ref} style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg
        width={size}
        height={size}
        role="img"
        aria-label={props.parts.map((p) => `${p.label} ${total ? Math.round((p.value / total) * 100) : 0}%`).join(', ')}
        style={{ display: 'block' }}
      >
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: 'var(--track)' }} strokeWidth={stroke} />
        {total > 0 &&
          props.parts.map((p, i) => {
            const len = (Math.max(0, p.value) / total) * c
            const offset = acc
            acc += len
            if (len <= 0) return null
            const drawn = Math.max(0.5, len - gapLen)
            return (
              <circle
                key={p.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                style={{ stroke: p.color, opacity: active != null && active !== i ? 0.4 : 1, transition: 'opacity 150ms', cursor: 'pointer' }}
                strokeWidth={active === i ? stroke + 4 : stroke}
                strokeDasharray={`${drawn} ${c - drawn}`}
                strokeDashoffset={-offset - gapLen / 2}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                onPointerDown={() => setActive(active === i ? null : i)}
              />
            )
          })}
      </svg>
      <div style={{ position: 'absolute', inset: stroke + 4, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', pointerEvents: 'none' }}>
        {ap && total > 0 ? (
          <>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{Math.round((ap.value / total) * 100)}%</div>
            <div className="label-xs">{ap.label}</div>
          </>
        ) : (
          props.children
        )}
      </div>
    </div>
  )
}
