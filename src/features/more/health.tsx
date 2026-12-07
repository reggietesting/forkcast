import { useState } from 'react'
import type { AppState } from '../../types'
import { setState, useAppState } from '../../store'
import { setWeight } from '../../actions'
import { formatDay, today } from '../../dates'
import { fmt } from '../../nutrients'
import { Card, NumberField, Row, SheetPage, TextField } from '../../ui/kit'
import { openSheet, toast } from '../../ui/nav'
import { parseHealthText, type HealthParse } from './parseHealth'

function template(unit: 'lb' | 'kg') {
  return `FORKCAST steps=[Steps sum] active=[Energy sum] weight=[Weight] unit=${unit} minutes=[Workout minutes] date=[Current Date]`
}

export function openHealthImport() {
  openSheet(<HealthImport />)
}

export function lastHealthImport(s: AppState): { date: string; at: number } | null {
  let best: { date: string; at: number } | null = null
  for (const [date, h] of Object.entries(s.health)) if (!best || h.importedAt > best.at) best = { date, at: h.importedAt }
  return best
}

function applyImport(r: HealthParse): string | null {
  if (!r.found.some((f) => f !== 'date')) return null
  const date = r.date > today() ? today() : r.date
  setState((s) => {
    const prev = s.health[date]
    s.health[date] = {
      ...prev,
      ...(r.steps != null ? { steps: r.steps } : {}),
      ...(r.activeKcal != null ? { activeKcal: r.activeKcal } : {}),
      ...(r.workoutMinutes != null ? { workoutMinutes: r.workoutMinutes } : {}),
      importedAt: Date.now(),
    }
  })
  if (r.weightKg != null) setWeight(date, r.weightKg)
  const parts: string[] = []
  if (r.steps != null) parts.push(`${fmt(r.steps)} steps`)
  if (r.activeKcal != null) parts.push(`${fmt(r.activeKcal)} kcal`)
  if (r.workoutMinutes != null) parts.push(`${fmt(r.workoutMinutes)} min`)
  if (r.weight != null) parts.push(`${fmt(r.weight, 1)} ${r.weightUnit}`)
  return `Imported ${parts.join(' · ')}${date !== today() ? ` for ${formatDay(date)}` : ''}`
}

function HealthImport() {
  const s = useAppState()
  const [text, setText] = useState('')
  const [manual, setManual] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [steps, setSteps] = useState<number | undefined>(s.health[today()]?.steps)
  const fallbackUnit: 'lb' | 'kg' = s.profile.units === 'imperial' ? 'lb' : 'kg'

  const read = (raw: string) => {
    const r = parseHealthText(raw, { fallbackUnit })
    const summary = applyImport(r)
    if (!summary) {
      setStatus({ ok: false, text: 'No steps, energy, workout minutes or weight found in that text. Check the Text action in your Shortcut.' })
      return
    }
    const note = r.unitGuessed ? ` Weight unit wasn’t in the text, so ${r.weightUnit} was assumed.` : ''
    setStatus({ ok: true, text: summary + '.' + note })
    toast(summary)
  }

  const paste = async () => {
    try {
      if (!navigator.clipboard?.readText) throw new Error('unsupported')
      const clip = await navigator.clipboard.readText()
      if (!clip.trim()) {
        setStatus({ ok: false, text: 'The clipboard is empty. Run the “Forkcast sync” Shortcut first, then come back and paste.' })
        return
      }
      setText(clip)
      read(clip)
    } catch {
      setManual(true)
      setStatus({ ok: false, text: 'Couldn’t read the clipboard. Long-press the box below, tap Paste, then tap Read.' })
    }
  }

  const copyTemplate = async () => {
    try {
      await navigator.clipboard.writeText(template(fallbackUnit))
      toast('Template copied')
    } catch {
      toast('Couldn’t copy; type it in by hand')
    }
  }

  const history = Object.entries(s.health)
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 7)

  return (
    <SheetPage title="Apple Health">
      <Card className="hero">
        <div className="label-xs mo-label-top">Sync from Shortcuts</div>
        <button className="btn primary block" onClick={paste}>
          Paste from Health
        </button>
        {status && <div className={`notice mo-status ${status.ok ? 'mo-ok' : 'mo-err'}`}>{status.text}</div>}
        {manual ? (
          <div className="mo-gap">
            <TextField multiline label="Shortcut text" value={text} onChange={setText} placeholder="FORKCAST steps=8123 active=412 weight=180.2 unit=lb minutes=35 date=2026-12-07" />
            <button className="btn block" disabled={!text.trim()} onClick={() => read(text)}>
              Read
            </button>
          </div>
        ) : (
          <button className="link mo-gap-sm" onClick={() => setManual(true)}>
            Paste the text by hand instead
          </button>
        )}
      </Card>

      <div className="section-label">Steps today</div>
      <Card>
        <div className="mo-inline">
          <NumberField value={steps} onChange={setSteps} suffix="steps" placeholder="0" />
          <button
            className="btn"
            disabled={steps == null}
            onClick={() => {
              setState((st) => {
                st.health[today()] = { ...st.health[today()], steps: Math.round(steps ?? 0), importedAt: Date.now() }
              })
              toast(`Saved ${fmt(steps)} steps`)
            }}
          >
            Save
          </button>
        </div>
        <div className="muted small">
          Goal: <span className="mo-hl">{fmt(s.goals.stepsGoal)}</span> steps a day.
        </div>
      </Card>

      {history.length > 0 && (
        <>
          <div className="section-label">Recent days</div>
          <Card>
            {history.map(([date, h]) => (
              <Row
                key={date}
                title={formatDay(date)}
                sub={[h.activeKcal != null ? `${fmt(h.activeKcal)} active kcal` : '', h.workoutMinutes ? `${fmt(h.workoutMinutes)} min workouts` : ''].filter(Boolean).join(' · ') || 'Steps only'}
                right={
                  <span className="num mo-val">
                    {h.steps != null ? fmt(h.steps) : '–'}
                    {h.steps != null && <span className="mo-unit">steps</span>}
                  </span>
                }
              />
            ))}
          </Card>
        </>
      )}

      <div className="section-label">One-time setup</div>
      <Card>
        <div className="small mo-para">
          iPhone web apps can’t read Apple Health directly. A small Shortcut bridges the gap: it collects today’s numbers and copies them as one line of text, and Forkcast reads that line.
        </div>
        <ol className="mo-steps">
          <li>
            Open the <b>Shortcuts</b> app and tap <b>+</b> for a new Shortcut. Add <b>Find Health Samples</b>: Type <b>Steps</b>, Start Date <b>is Today</b>. Then add{' '}
            <b>Calculate Statistics</b> set to <b>Sum</b>.
          </li>
          <li>
            Add <b>Find Health Samples</b>: Type <b>Active Energy</b>, Start Date <b>is Today</b>, then <b>Calculate Statistics</b> (<b>Sum</b>).
          </li>
          <li>
            Optional: <b>Find Health Samples</b>: Type <b>Weight</b>, Sort by <b>Start Date</b>, Order <b>Latest First</b>, Limit <b>1</b>.
          </li>
          <li>
            Optional: <b>Find Health Samples</b>: Type <b>Workouts</b>, Start Date <b>is Today</b>, then <b>Calculate Statistics</b>: <b>Sum</b> of <b>Duration</b> (minutes).
          </li>
          <li>
            Add a <b>Text</b> action with exactly this, swapping each [bracket] for the matching variable (tap the spot, then pick it above the keyboard):
            <code className="mo-code">{template(fallbackUnit)}</code>
            <button className="link" onClick={copyTemplate}>
              Copy this template
            </button>
            <div className="muted small">
              Set <b>unit</b> to <b>lb</b> or <b>kg</b> to match Health. Tap the Current Date variable and set its format to Custom: <b>yyyy-MM-dd</b>.
            </div>
          </li>
          <li>
            Add <b>Copy to Clipboard</b>.
          </li>
          <li>
            Name it <b>Forkcast sync</b>. Add it to your Home Screen, or make a personal Automation (for example daily at 9 PM) that runs it.
          </li>
        </ol>
        <div className="small mo-para">Then open Forkcast here and tap “Paste from Health”. iPhone will ask to allow pasting; tap Allow Paste.</div>
      </Card>
      <div className="muted small mo-foot-note">
        Steps and active energy show on the Today screen. Workouts you log in Forkcast are what count toward eating back calories, so active energy isn’t added twice.
      </div>
    </SheetPage>
  )
}

export function healthSummary(s: AppState): string {
  const last = lastHealthImport(s)
  return last ? `Last sync ${formatDay(last.date)}` : 'Steps, energy and weight via Shortcuts'
}
