import { useEffect, useMemo, useState } from 'react'
import './more.css'
import type { Fast } from '../../types'
import { setState, useAppState, useStore } from '../../store'
import { addDays, formatDay, formatDuration, toKey, today } from '../../dates'
import { Card, Empty, Ring, Row, SheetPage, confirmAction } from '../../ui/kit'
import { openSheet, toast } from '../../ui/nav'
import { openActions } from '../../ui/actionsheet'
import { IconClock } from '../../ui/icons'
import { fmt } from '../../nutrients'

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [active])
  return now
}

function phaseFor(hours: number): string {
  if (hours < 4) return 'Digesting'
  if (hours < 12) return 'Fasting'
  if (hours < 18) return 'Deep in it'
  return 'Long fast'
}

function clockTime(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

function whenLabel(ms: number): string {
  return `${formatDay(toKey(new Date(ms)))}, ${clockTime(ms)}`
}

function hoursLabel(ms: number): string {
  const h = ms / 3600000
  return h >= 10 ? `${fmt(h, 0)} h` : `${fmt(h, 1)} h`
}

function toLocalInput(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function fromLocalInput(v: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v)
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])).getTime()
}

function hit(f: Fast): boolean {
  return f.end - f.start >= f.targetHours * 3600000
}

export function fastStats(history: Fast[]) {
  const sorted = [...history].sort((a, b) => b.end - a.end)
  const last7 = sorted.slice(0, 7)
  const avg = last7.length ? last7.reduce((a, f) => a + (f.end - f.start), 0) / last7.length : 0
  const longest = sorted.reduce((a, f) => Math.max(a, f.end - f.start), 0)
  const days = new Set(sorted.filter(hit).map((f) => toKey(new Date(f.end))))
  let d = today()
  if (!days.has(d)) d = addDays(d, -1)
  let streak = 0
  while (days.has(d)) {
    streak++
    d = addDays(d, -1)
  }
  return { sorted, avg, longest, streak, count: sorted.length }
}

function MiniRing(props: { frac: number }) {
  const r = 7
  const c = 2 * Math.PI * r
  const done = props.frac >= 1
  return (
    <svg width={18} height={18} viewBox="0 0 18 18" className="mo-mini-ring">
      <circle cx={9} cy={9} r={r} fill="none" stroke="var(--track)" strokeWidth={2.5} />
      <circle
        cx={9}
        cy={9}
        r={r}
        fill="none"
        stroke={done ? 'var(--good)' : 'var(--accent)'}
        strokeWidth={2.5}
        strokeLinecap="butt"
        strokeDasharray={`${c * Math.min(1, props.frac)} ${c}`}
        transform="rotate(-90 9 9)"
      />
    </svg>
  )
}

export function FastingChip() {
  const active = useStore((s) => s.fasting.active)
  const now = useNow(!!active)
  if (!active) {
    return (
      <button className="btn mo-fast-chip" onClick={openFasting}>
        <IconClock /> Start fast
      </button>
    )
  }
  const elapsed = Math.max(0, now - active.start)
  const frac = elapsed / (active.targetHours * 3600000)
  return (
    <button className={`btn mo-fast-chip on ${frac >= 1 ? 'done' : ''}`} onClick={openFasting} aria-label="Fasting timer">
      <MiniRing frac={frac} />
      <span className="num">{formatDuration(elapsed)}</span>
    </button>
  )
}

export function openFasting() {
  openSheet(<FastingSheet />)
}

export function startFast(targetHours: number, start = Date.now()) {
  setState((s) => {
    s.fasting.active = { start, targetHours }
  })
}

export function endFast() {
  let summary = ''
  setState((s) => {
    const a = s.fasting.active
    if (!a) return
    const fast = { start: a.start, end: Date.now(), targetHours: a.targetHours }
    s.fasting.history.push(fast)
    s.fasting.active = undefined
    summary = `Fast ended at ${formatDuration(fast.end - fast.start)}${hit(fast) ? ' · target hit' : ''}`
  })
  if (summary) toast(summary)
}

const TARGETS = [12, 14, 16, 18, 20, 24, 36]

function FastingSheet() {
  const s = useAppState()
  const active = s.fasting.active
  const now = useNow(true)
  const [pick, setPick] = useState(s.goals.fastingHours)
  const [editing, setEditing] = useState(false)
  const stats = useMemo(() => fastStats(s.fasting.history), [s.fasting.history])
  const target = active?.targetHours ?? pick
  const elapsed = active ? Math.max(0, now - active.start) : 0
  const targetMs = target * 3600000
  const reached = !!active && elapsed >= targetMs
  const lastEnd = stats.sorted[0]?.end

  const setTarget = (h: number) => {
    if (active) {
      setState((st) => {
        if (st.fasting.active) st.fasting.active.targetHours = h
      })
    } else setPick(h)
  }

  const changeStart = (v: string) => {
    const ms = fromLocalInput(v)
    if (ms == null) return
    if (ms > Date.now()) {
      toast('The start can’t be in the future')
      return
    }
    setState((st) => {
      if (st.fasting.active) st.fasting.active.start = ms
    })
  }

  return (
    <SheetPage title="Fasting">
      <Card className="hero mo-fast-hero">
        <div className="mo-fast-ring">
          <Ring value={Math.min(elapsed, targetMs)} max={targetMs} size={244} stroke={14} ticks color={reached ? 'var(--good)' : 'var(--accent)'}>
            {active ? (
              <>
                <div className={`label-xs ${reached ? 'mo-good' : ''}`}>{reached ? 'Target reached' : phaseFor(elapsed / 3600000)}</div>
                <div className={`mo-fast-time num ${reached ? 'reached' : ''}`}>{formatDuration(elapsed)}</div>
                <div className="mo-fast-sub">
                  {reached ? `+${formatDuration(elapsed - targetMs)} over` : `${formatDuration(targetMs - elapsed)} to go`}
                </div>
              </>
            ) : (
              <>
                <div className="label-xs">Not fasting</div>
                <div className="mo-fast-time num">
                  {target}
                  <span className="mo-unit">h</span>
                </div>
                <div className="mo-fast-sub">{lastEnd ? `Last fast ended ${hoursLabel(now - lastEnd)} ago` : 'Ready when you are'}</div>
              </>
            )}
          </Ring>
        </div>
        {active && (
          <div className="mo-fast-times">
            <div className="stat">
              <div className="label-xs">Started</div>
              <div className="mo-fast-when">{whenLabel(active.start)}</div>
            </div>
            <div className="stat">
              <div className="label-xs">{reached ? 'Target was' : 'Ends'}</div>
              <div className="mo-fast-when">{whenLabel(active.start + targetMs)}</div>
            </div>
          </div>
        )}
        <div className="section-label mo-tight">Target</div>
        <div className="chips mo-wrap">
          {TARGETS.map((h) => (
            <button key={h} className={`chip ${target === h ? 'on' : ''}`} onClick={() => setTarget(h)}>
              {h} h
            </button>
          ))}
        </div>
        {active ? (
          <>
            <button className="btn primary block mo-gap" onClick={endFast}>
              End fast
            </button>
            {editing ? (
              <label className="field mo-gap">
                <span className="field-label">Started at</span>
                <span className="field-input">
                  <input type="datetime-local" value={toLocalInput(active.start)} max={toLocalInput(now)} onChange={(e) => changeStart(e.target.value)} />
                </span>
              </label>
            ) : null}
            <div className="btn-row mo-gap">
              <button className="btn" onClick={() => setEditing(!editing)}>
                {editing ? 'Done' : 'Edit start time'}
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  if (!confirmAction('Cancel this fast? It won’t be saved to your history.')) return
                  setState((st) => {
                    st.fasting.active = undefined
                  })
                  toast('Fast cancelled')
                }}
              >
                Cancel fast
              </button>
            </div>
          </>
        ) : (
          <>
            <button
              className="btn primary block mo-gap"
              onClick={() => {
                startFast(pick)
                toast(`Fast started · ${pick} h target`)
              }}
            >
              Start fast
            </button>
            <button
              className="btn block mo-gap"
              onClick={() => {
                startFast(pick)
                setEditing(true)
              }}
            >
              I started earlier
            </button>
          </>
        )}
      </Card>

      <div className="section-label">Stats</div>
      <div className="stat-grid">
        <div className="stat">
          <div className="stat-val">{stats.count ? hoursLabel(stats.avg) : '–'}</div>
          <div className="stat-lbl">Average (last 7)</div>
        </div>
        <div className="stat">
          <div className="stat-val">{stats.count ? hoursLabel(stats.longest) : '–'}</div>
          <div className="stat-lbl">Longest</div>
        </div>
        <div className="stat">
          <div className="stat-val">{stats.streak}</div>
          <div className="stat-lbl">Day streak</div>
        </div>
      </div>

      <div className="section-label">History</div>
      <Card>
        {stats.sorted.slice(0, 20).map((f, i) => (
          <Row
            key={`${f.start}-${f.end}`}
            onClick={() =>
              openActions(formatDay(toKey(new Date(f.start))), [
                {
                  label: 'Delete this fast',
                  danger: true,
                  run: () =>
                    setState((st) => {
                      st.fasting.history = st.fasting.history.filter((x) => !(x.start === f.start && x.end === f.end))
                    }),
                },
              ])
            }
            title={
              <span className="num mo-val">
                <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                {formatDuration(f.end - f.start)}
              </span>
            }
            sub={`${formatDay(toKey(new Date(f.start)))} ${clockTime(f.start)} → ${clockTime(f.end)} · ${f.targetHours} h target`}
            right={hit(f) ? <span className="pill good">Hit</span> : <span className="pill">Short</span>}
          />
        ))}
        {!stats.count && <Empty title="No fasts yet" sub="Finished fasts show up here with their length and whether they hit the target." />}
      </Card>
      <div className="muted small mo-foot-note">The labels are just a rough guide to how long you’ve gone. Stop any time you don’t feel well.</div>
    </SheetPage>
  )
}
