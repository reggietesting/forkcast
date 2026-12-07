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

function linePath(pts: [number, number][]): string {
  return pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('')
}

function barPath(x: number, base: number, w: number, h: number): string {
  const k = Math.min(w * 0.4, h * 0.5, 6)
  const top = base - h
  return `M${x},${base}L${x + k},${top}H${x + w}L${x + w - k},${base}Z`
}

function diamondPath(x: number, y: number, r: number): string {
  return `M${x},${y - r}L${x + r},${y}L${x},${y + r}L${x - r},${y}Z`
}

const axisText: CSSProperties = { fill: 'var(--muted)', fontFamily: 'var(--font-display)', fontSize: 13, letterSpacing: '0.04em', fontVariantNumeric: 'tabular-nums' }

const tipMuted = 'color-mix(in srgb, var(--hl-text) 62%, transparent)'

const tipStyle: CSSProperties = {
  position: 'absolute',
  width: 156,
  isolation: 'isolate',
  color: 'var(--hl-text)',
  padding: '7px 14px 8px 16px',
  fontSize: 11.5,
  fontWeight: 600,
  lineHeight: 1.35,
  pointerEvents: 'none',
  zIndex: 3,
  animation: 'fade-in 160ms ease',
}

const tipShape = 'polygon(9px 0, 100% 0, calc(100% - 9px) 100%, 0 100%)'

function Tip(props: { x: number; width: number; top?: number; children: ReactNode }) {
  const left = Math.max(0, Math.min(props.width - 160, props.x - 78))
  return (
    <div style={{ ...tipStyle, left, top: props.top ?? 0 }}>
      <span style={{ position: 'absolute', inset: 0, zIndex: -2, background: 'var(--accent2)', clipPath: tipShape, transform: 'translate(4px, 4px)' }} />
      <span style={{ position: 'absolute', inset: 0, zIndex: -1, background: 'var(--hl)', clipPath: tipShape }} />
      {props.children}
    </div>
  )
}

function TipHead(props: { children: ReactNode }) {
  return <div style={{ color: tipMuted, fontSize: 9.5, fontWeight: 800, letterSpacing: '0.16em', textTransform: 'uppercase', marginBottom: 2 }}>{props.children}</div>
}

function TipRow(props: { mark: ReactNode; value: ReactNode; label?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      {props.mark}
      <strong className="num" style={{ fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: 19, letterSpacing: '0.02em', lineHeight: 1.1, whiteSpace: 'nowrap' }}>
        {props.value}
      </strong>
      {props.label && <span style={{ marginLeft: 'auto', color: tipMuted, fontSize: 9.5, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{props.label}</span>}
    </div>
  )
}

function LineKey(props: { color: string; dashed?: boolean }) {
  return (
    <svg width={16} height={8} style={{ flexShrink: 0 }}>
      <line x1={0} y1={4} x2={16} y2={4} style={{ stroke: props.color }} strokeWidth={2.5} strokeLinecap="butt" strokeDasharray={props.dashed ? '4 3' : undefined} />
    </svg>
  )
}

function DiamondKey(props: { color: string }) {
  return (
    <svg width={10} height={10} style={{ flexShrink: 0 }}>
      <path d={diamondPath(5, 5, 4.5)} style={{ fill: props.color }} />
    </svg>
  )
}

function RectKey(props: { color: string }) {
  return <span style={{ display: 'inline-block', width: 12, height: 10, background: props.color, flexShrink: 0, clipPath: 'polygon(3px 0, 100% 0, calc(100% - 3px) 100%, 0 100%)' }} />
}

const legendStyle: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: '4px 14px', fontFamily: 'var(--font-display)', fontSize: 15, letterSpacing: '0.05em', color: 'var(--muted)', marginTop: 10 }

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
    return linePath(list)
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
  const r = yDots > 120 ? 2.5 : yDots > 45 ? 3.5 : 5
  const ring = r > 3 ? 1.5 : 1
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
                <text x={padL + plotW + 8} y={Y(t) + 5} style={axisText}>
                  {f(t)}
                </text>
              </g>
            ))}
            {goal != null && geo.goalIn && (
              <g>
                <line x1={padL} x2={padL + plotW} y1={Y(goal)} y2={Y(goal)} style={{ stroke: 'var(--accent)' }} strokeWidth={1.5} strokeDasharray="7 5" strokeLinecap="butt" />
                <text x={padL + 2} y={Y(goal) - 5} style={{ ...axisText, fill: 'var(--accent)' }}>
                  {labels.goal}
                </text>
              </g>
            )}
            {trendPath && <path d={trendPath} transform="translate(0 3)" fill="none" style={{ stroke: 'var(--accent2)' }} strokeWidth={2.5} strokeLinecap="butt" strokeLinejoin="miter" />}
            {pts.map((p, i) =>
              p.y != null ? <path key={p.x} d={diamondPath(X(i), Y(p.y), r)} style={{ fill: 'var(--muted)', stroke: 'var(--surface)' }} strokeWidth={ring} /> : null,
            )}
            {trendPath && <path d={trendPath} fill="none" style={{ stroke: 'var(--accent)' }} strokeWidth={2.5} strokeLinecap="butt" strokeLinejoin="miter" />}
            {ap && active != null && (
              <g>
                <line x1={X(active)} x2={X(active)} y1={padT - 4} y2={padT + plotH} style={{ stroke: 'var(--hl)', opacity: 0.6 }} strokeWidth={1} />
                {ap.y != null && <path d={diamondPath(X(active), Y(ap.y), 7)} style={{ fill: 'var(--hl)', stroke: 'var(--surface)' }} strokeWidth={2} />}
                {ap.trend != null && <rect x={X(active) - 5} y={Y(ap.trend) - 5} width={10} height={10} style={{ fill: 'var(--accent)', stroke: 'var(--surface)' }} strokeWidth={2} />}
              </g>
            )}
            <text x={padL} y={height - 5} style={axisText}>
              {axisDate(pts[0].x, spanDays)}
            </text>
            {pts.length > 2 && plotW > 200 && (
              <text x={X(mid)} y={height - 5} textAnchor="middle" style={axisText}>
                {axisDate(pts[mid].x, spanDays)}
              </text>
            )}
            {pts.length > 1 && (
              <text x={padL + plotW} y={height - 5} textAnchor="end" style={axisText}>
                {axisDate(pts[pts.length - 1].x, spanDays)}
              </text>
            )}
          </svg>
        )}
        {ap && active != null && (
          <Tip x={X(active)} width={width} top={-6}>
            <TipHead>{longDate(ap.x)}</TipHead>
            {ap.trend != null && <TipRow mark={<LineKey color="var(--accent2)" />} value={`${f(ap.trend)} ${props.unit}`} label={labels.trend} />}
            {ap.y != null ? (
              <TipRow mark={<DiamondKey color="var(--hl-text)" />} value={`${f(ap.y)} ${props.unit}`} label={labels.y} />
            ) : (
              geo.hasY && <div style={{ color: tipMuted }}>No weigh-in</div>
            )}
          </Tip>
        )}
      </div>
      {(geo.hasY && geo.hasTrend) || goal != null ? (
        <div style={legendStyle}>
          {geo.hasY && <LegendItem mark={<DiamondKey color="var(--muted)" />}>{labels.y}</LegendItem>}
          {geo.hasTrend && <LegendItem mark={<LineKey color="var(--accent)" />}>{labels.trend}</LegendItem>}
          {goal != null && (
            <LegendItem mark={<LineKey color="var(--accent)" dashed />}>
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
                <line x1={0} x2={plotW} y1={Y(t)} y2={Y(t)} style={{ stroke: 'var(--line)' }} strokeWidth={t === 0 ? 2 : 1} />
                <text x={plotW + 8} y={Y(t) + 5} style={axisText}>
                  {t >= 10000 ? `${fmt(t / 1000)}K` : fmt(t)}
                </text>
              </g>
            ))}
            {bars.map((b, i) => {
              const x = i * slot + (slot - bw) / 2
              const faded = active != null && active !== i
              const h = b.value > 0 ? Math.max(2, base - Y(b.value)) : 3
              return (
                <g key={i} style={{ opacity: faded ? 0.4 : 1, transition: 'opacity 150ms' }}>
                  {!b.dim && active === i && b.value > 0 && <path d={barPath(x + 3, base, bw, h)} style={{ fill: 'var(--accent2)' }} />}
                  {!b.dim && <path d={barPath(x, base, bw, h)} style={{ fill: barColor(b) }} />}
                  {b.target != null && b.target > 0 && (
                    <line
                      x1={x - 2}
                      x2={x + bw + 2}
                      y1={Y(b.target)}
                      y2={Y(b.target)}
                      style={{ stroke: 'var(--hl)', opacity: b.dim ? 0.3 : 0.85 }}
                      strokeWidth={2}
                      strokeLinecap="butt"
                    />
                  )}
                  {(i % every === (n - 1) % every || n <= 16) && (
                    <text x={x + bw / 2} y={height - 5} textAnchor="middle" style={{ ...axisText, fill: active === i ? 'var(--accent)' : 'var(--muted)' }}>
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
            <TipHead>{ab.title ?? ab.label}</TipHead>
            {ab.dim && !ab.value ? (
              <div style={{ color: tipMuted }}>Still to come</div>
            ) : ab.value ? (
              <TipRow mark={<RectKey color={barColor(ab)} />} value={`${fmt(ab.value)} ${props.unit}`} />
            ) : (
              <div style={{ color: tipMuted }}>Nothing logged</div>
            )}
            {ab.target != null && ab.target > 0 && (
              <div className="num" style={{ color: tipMuted }}>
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
          <LegendItem mark={<LineKey color="var(--hl)" />}>Target</LegendItem>
        </div>
      )}
    </div>
  )
}

export type HeatCell = { date: string; level: 0 | 1 | 2 | 3; title?: string }

const heatFill = [
  'var(--track)',
  'color-mix(in srgb, var(--accent) 30%, var(--track))',
  'color-mix(in srgb, var(--accent) 62%, var(--track))',
  'var(--accent)',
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
              <text key={m.x} x={m.x} y={12} style={axisText}>
                {m.text}
              </text>
            ))}
            {['M', '', 'W', '', 'F', '', ''].map((l, r) =>
              l ? (
                <text key={r} x={0} y={top + r * (cell + gap) + cell / 2 + 5} style={{ ...axisText, fontSize: 12 }}>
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
                  style={{
                    fill: heatFill[data?.level ?? 0],
                    stroke: active === date ? 'var(--hl)' : date === t ? 'var(--accent2)' : 'none',
                  }}
                  strokeWidth={2}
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
            <TipHead>{longDate(active)}</TipHead>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, letterSpacing: '0.03em', lineHeight: 1.1 }}>{ac?.title ?? 'Nothing logged'}</div>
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
    path = linePath(pts)
    last = pts[pts.length - 1]
  }
  return (
    <div ref={ref} style={{ height, width: '100%' }}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true" style={{ display: 'block' }}>
          {vals.length > 1 && <path d={path} transform="translate(0 2)" fill="none" style={{ stroke: 'var(--accent2)', opacity: 0.7 }} strokeWidth={2} strokeLinecap="butt" strokeLinejoin="miter" />}
          {vals.length > 1 && <path d={path} fill="none" style={{ stroke: color }} strokeWidth={2} strokeLinecap="butt" strokeLinejoin="miter" />}
          {last && <path d={diamondPath(last[0], last[1], 4.5)} style={{ fill: color, stroke: 'var(--surface)' }} strokeWidth={1.5} />}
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
        <circle cx={size / 2} cy={size / 2} r={r - stroke / 2 - 4} fill="none" style={{ stroke: 'var(--line)' }} strokeWidth={1} strokeDasharray="2 4" />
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
                strokeLinecap="butt"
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
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 34, lineHeight: 0.9, fontVariantNumeric: 'tabular-nums', color: ap.color }}>{Math.round((ap.value / total) * 100)}%</div>
            <div className="label-xs">{ap.label}</div>
          </>
        ) : (
          props.children
        )}
      </div>
    </div>
  )
}
