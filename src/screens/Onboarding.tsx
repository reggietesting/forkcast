import { useState } from 'react'
import type { GoalMode, Sex } from '../types'
import { getState, setState } from '../store'
import { Card, NumberField, Segmented } from '../ui/kit'
import { today } from '../dates'
import { CM_PER_IN, displayToKg, staticTdee, targetFor, weightUnit } from '../calc'
import { fmt } from '../nutrients'

export const ACTIVITY_LEVELS: { value: number; label: string; sub: string }[] = [
  { value: 1.2, label: 'Mostly sitting', sub: 'Desk job, little walking' },
  { value: 1.375, label: 'Lightly active', sub: 'On your feet some, or 1–3 workouts a week' },
  { value: 1.55, label: 'Active', sub: '3–5 workouts a week or an active job' },
  { value: 1.725, label: 'Very active', sub: 'Hard training 6–7 days a week' },
  { value: 1.9, label: 'Athlete', sub: 'Physical job plus hard training' },
]

export default function Onboarding() {
  const init = getState()
  const [units, setUnits] = useState(init.profile.units)
  const [sex, setSex] = useState<Sex>(init.profile.sex)
  const [birthYear, setBirthYear] = useState<number | undefined>(init.profile.birthYear)
  const [heightCm, setHeightCm] = useState<number | undefined>(init.profile.heightCm)
  const [weight, setWeight] = useState<number | undefined>()
  const [goalWeight, setGoalWeight] = useState<number | undefined>()
  const [activity, setActivity] = useState(init.profile.activity)
  const [mode, setMode] = useState<GoalMode>('cut')
  const [rate, setRate] = useState(0.4536)

  const ft = heightCm ? Math.floor(heightCm / CM_PER_IN / 12) : undefined
  const inch = heightCm ? Math.round(heightCm / CM_PER_IN - (ft ?? 0) * 12) : undefined
  const ready = birthYear && heightCm && weight

  const preview = () => {
    if (!ready) return null
    const kg = displayToKg(weight!, units)
    const s = structuredClone(getState())
    s.profile = { sex, birthYear: birthYear!, heightCm: heightCm!, activity, units }
    s.weights = [{ date: today(), kg }]
    s.goals = { ...s.goals, mode, rateKgPerWeek: rate, adaptive: true }
    return { tdee: staticTdee(s, kg), t: targetFor(s) }
  }
  const p = preview()
  const rateLabel = (kg: number) => (units === 'imperial' ? `${fmt(kg / 0.45359237, 2)} lb/wk` : `${kg} kg/wk`)

  const finish = () => {
    if (!ready) return
    setState((s) => {
      s.profile = { sex, birthYear: birthYear!, heightCm: heightCm!, activity, units }
      s.weights = s.weights.filter((w) => w.date !== today())
      s.weights.push({ date: today(), kg: displayToKg(weight!, units) })
      s.goals.mode = mode
      s.goals.rateKgPerWeek = rate
      s.goals.proteinGPerKg = mode === 'cut' ? 2 : 1.8
      s.goals.targetWeightKg = goalWeight ? displayToKg(goalWeight, units) : undefined
      s.onboarded = true
    })
  }

  return (
    <div className="onboard">
      <h1>Forkcast</h1>
      <p className="muted" style={{ marginTop: 0, marginBottom: 20 }}>
        A few details so your calorie target fits you. Everything stays on this phone.
      </p>
      <Card>
        <Segmented
          value={units}
          options={[
            { value: 'imperial', label: 'lb / ft' },
            { value: 'metric', label: 'kg / cm' },
          ]}
          onChange={(u) => {
            setUnits(u)
            setRate(u === 'imperial' ? 0.4536 : 0.5)
          }}
        />
        <div style={{ height: 12 }} />
        <Segmented
          value={sex}
          options={[
            { value: 'male', label: 'Male' },
            { value: 'female', label: 'Female' },
          ]}
          onChange={setSex}
        />
        <div style={{ height: 12 }} />
        <NumberField label="Birth year" value={birthYear} onChange={setBirthYear} />
        {units === 'imperial' ? (
          <div className="grid2">
            <NumberField label="Height" value={ft} suffix="ft" onChange={(v) => setHeightCm(((v ?? 0) * 12 + (inch ?? 0)) * CM_PER_IN)} />
            <NumberField label=" " value={inch} suffix="in" onChange={(v) => setHeightCm(((ft ?? 0) * 12 + (v ?? 0)) * CM_PER_IN)} />
          </div>
        ) : (
          <NumberField label="Height" value={heightCm} suffix="cm" onChange={setHeightCm} />
        )}
        <div className="grid2">
          <NumberField label="Current weight" value={weight} onChange={setWeight} suffix={weightUnit(units)} />
          <NumberField label="Goal weight (optional)" value={goalWeight} onChange={setGoalWeight} suffix={weightUnit(units)} />
        </div>
      </Card>
      <div className="section-label">How active are you?</div>
      <Card>
        {ACTIVITY_LEVELS.map((a) => (
          <div key={a.value} className="row tappable" onClick={() => setActivity(a.value)}>
            <div className="row-main">
              <div className="row-title">{a.label}</div>
              <div className="row-sub">{a.sub}</div>
            </div>
            <span style={{ color: 'var(--accent)', fontWeight: 800 }}>{activity === a.value ? '✓' : ''}</span>
          </div>
        ))}
      </Card>
      <div className="section-label">Goal</div>
      <Card>
        <Segmented
          value={mode}
          options={[
            { value: 'cut', label: 'Lose' },
            { value: 'maintain', label: 'Maintain' },
            { value: 'bulk', label: 'Gain' },
          ]}
          onChange={setMode}
        />
        {mode !== 'maintain' && (
          <>
            <div style={{ height: 12 }} />
            <Segmented
              value={rate}
              options={(units === 'imperial'
                ? (mode === 'cut' ? [0.5, 1, 1.5, 2] : [0.25, 0.5, 1]).map((lb) => Math.round(lb * 0.45359237 * 10000) / 10000)
                : mode === 'cut'
                  ? [0.25, 0.5, 0.75, 1]
                  : [0.1, 0.25, 0.5]
              ).map((r) => ({ value: r, label: rateLabel(r) }))}
              onChange={setRate}
            />
          </>
        )}
      </Card>
      {p && (
        <Card>
          <div className="muted small">Estimated maintenance: {fmt(p.tdee)} kcal</div>
          <div className="big-num" style={{ margin: '6px 0' }}>
            {fmt(p.t.kcal)} kcal / day
          </div>
          <div className="small muted">
            {p.t.protein} g protein · {p.t.carbs} g carbs · {p.t.fat} g fat. This adjusts itself each week once you’ve logged food and weight for a couple of weeks.
          </div>
        </Card>
      )}
      <button className="btn primary block" disabled={!ready} onClick={finish} style={{ marginTop: 8 }}>
        Start tracking
      </button>
    </div>
  )
}
