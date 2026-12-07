import { useMemo } from 'react'
import type { AppState, GoalMode, Goals } from '../../types'
import { setState, useAppState } from '../../store'
import { CM_PER_IN, adaptiveTdee, age, bmr, displayToKg, kgToDisplay, latestWeight, projection, staticTdee, targetFor, trendSeries, weightUnit } from '../../calc'
import { formatShort } from '../../dates'
import { fmt } from '../../nutrients'
import { Card, NumberField, Segmented, SheetPage, Toggle } from '../../ui/kit'
import { openSheet } from '../../ui/nav'
import { ACTIVITY_LEVELS } from '../../screens/Onboarding'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function setGoal<K extends keyof Goals>(key: K, value: Goals[K]) {
  setState((s) => {
    if (value === undefined) delete s.goals[key]
    else s.goals[key] = value
  })
}

export function rateText(kg: number, units: AppState['profile']['units']): string {
  return units === 'imperial' ? `${fmt(kg * 2.2046, 2)} lb` : `${fmt(kg, 2)} kg`
}

export function rateOptions(mode: GoalMode, units: AppState['profile']['units']): number[] {
  if (units === 'imperial') return (mode === 'cut' ? [0.5, 1, 1.5, 2] : [0.25, 0.5, 1]).map((lb) => Math.round(lb * 0.45359237 * 10000) / 10000)
  return mode === 'cut' ? [0.25, 0.5, 0.75, 1] : [0.1, 0.25, 0.5]
}

export function goalSummary(s: AppState): string {
  const g = s.goals
  if (g.mode === 'maintain') return 'Maintain weight'
  return `${g.mode === 'cut' ? 'Lose' : 'Gain'} ${rateText(g.rateKgPerWeek, s.profile.units)} a week`
}

function dayList(days: number[]): string {
  const sorted = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
  return sorted.map((d) => DAY_NAMES[d]).join(', ')
}

function ClearLink(props: { show: boolean; onClear: () => void }) {
  if (!props.show) return null
  return (
    <button className="link mo-clear" onClick={props.onClear}>
      Clear
    </button>
  )
}

export function openGoals() {
  openSheet(<GoalsEditor />)
}

function GoalsEditor() {
  const s = useAppState()
  const g = s.goals
  const units = s.profile.units
  const imperial = units === 'imperial'
  const t = useMemo(() => targetFor(s), [s])
  const adaptive = useMemo(() => adaptiveTdee(s), [s])
  const formula = useMemo(() => staticTdee(s), [s])
  const proj = useMemo(() => projection(s), [s])
  const plain = useMemo(() => {
    const c = structuredClone(s)
    c.goals.weeklyBudget = false
    c.goals.proteinOverride = undefined
    c.goals.carbsOverride = undefined
    c.goals.fatOverride = undefined
    return targetFor(c)
  }, [s])
  const auto = useMemo(() => {
    const c = structuredClone(s)
    c.goals.weeklyBudget = false
    c.goals.calorieOverride = undefined
    return targetFor(c)
  }, [s])
  const kg = latestWeight(s)
  const series = useMemo(() => trendSeries(s), [s])
  const currentKg = series.length ? series[series.length - 1].trend : kg
  const rates = rateOptions(g.mode, units)
  const gPerUnit = imperial ? g.proteinGPerKg * 0.4536 : g.proteinGPerKg
  const banks = g.bankDays.length
  const budgetActive = g.weeklyBudget && banks > 0 && banks < 7

  const setMode = (mode: GoalMode) =>
    setState((st) => {
      st.goals.mode = mode
      if (mode !== 'maintain' && !rateOptions(mode, st.profile.units).includes(st.goals.rateKgPerWeek)) st.goals.rateKgPerWeek = rateOptions(mode, st.profile.units)[1]
    })

  const targetWarning = (() => {
    if (g.targetWeightKg == null) return null
    if (g.mode === 'cut' && g.targetWeightKg > currentKg + 0.2) return 'Your target is above your current weight. Switch to Gain, or lower the target.'
    if (g.mode === 'bulk' && g.targetWeightKg < currentKg - 0.2) return 'Your target is below your current weight. Switch to Lose, or raise the target.'
    return null
  })()

  return (
    <SheetPage title="Goals & targets">
      <div className="card hero mo-sticky">
        <div className="mo-preview">
          <div className="mo-preview-main">
            <div className="label-xs">Today’s target</div>
            <div className="mo-preview-num">
              {fmt(t.kcal)}
              <span className="mo-unit">kcal</span>
            </div>
          </div>
          <div className="mo-preview-macros">
            <span>
              <i className="dot" style={{ background: 'var(--protein)' }} />
              <span className="mo-macro-lbl">P</span>
              {t.protein} g
            </span>
            <span>
              <i className="dot" style={{ background: 'var(--carbs)' }} />
              <span className="mo-macro-lbl">C</span>
              {t.carbs} g
            </span>
            <span>
              <i className="dot" style={{ background: 'var(--fat)' }} />
              <span className="mo-macro-lbl">F</span>
              {t.fat} g
            </span>
          </div>
        </div>
        <div className="mo-preview-sub">
          Maintenance {fmt(t.maintenance)} kcal{t.notes.length ? ` · ${t.notes.join(' · ')}` : ''}
        </div>
      </div>

      <div className="section-label">Goal</div>
      <Card>
        <Segmented
          value={g.mode}
          options={[
            { value: 'cut', label: 'Lose' },
            { value: 'maintain', label: 'Maintain' },
            { value: 'bulk', label: 'Gain' },
          ]}
          onChange={setMode}
        />
        {g.mode !== 'maintain' && (
          <>
            <div className="field-label mo-label">Per week</div>
            <div className="chips mo-wrap">
              {rates.map((r) => (
                <button key={r} className={`chip ${g.rateKgPerWeek === r ? 'on' : ''}`} onClick={() => setGoal('rateKgPerWeek', r)}>
                  {rateText(r, units)}
                </button>
              ))}
            </div>
            <div className="muted small">
              About {fmt(Math.abs((g.rateKgPerWeek * 7700) / 7))} kcal a day {g.mode === 'cut' ? 'below' : 'above'} maintenance.
              {g.mode === 'cut' && g.rateKgPerWeek >= 1 ? ' That’s a fast pace; slower rates are easier to stick with.' : ''}
            </div>
          </>
        )}
        <div className="mo-field-row">
          <NumberField
            label="Target weight (optional)"
            value={g.targetWeightKg == null ? undefined : kgToDisplay(g.targetWeightKg, units)}
            onChange={(v) => setGoal('targetWeightKg', v == null || v <= 0 ? undefined : displayToKg(v, units))}
            suffix={weightUnit(units)}
            placeholder="None"
          />
          <ClearLink show={g.targetWeightKg != null} onClear={() => setGoal('targetWeightKg', undefined)} />
        </div>
        {targetWarning && <div className="notice">{targetWarning}</div>}
        {g.targetWeightKg != null && !targetWarning && proj && (
          <div className="muted small">
            {proj.weeks === 0
              ? 'You’re at your target weight.'
              : `At ${proj.basis === 'trend' ? 'your current pace' : 'your planned rate'}, around ${formatShort(proj.etaDate)} (${fmt(proj.weeks, 0)} weeks).`}
          </div>
        )}
      </Card>

      <div className="section-label">Calories</div>
      <Card>
        <Toggle label="Adaptive target" sub="Learn my real maintenance from my weight trend" value={g.adaptive} onChange={(v) => setGoal('adaptive', v)} />
        <div className="mo-compare">
          <div className="stat">
            <div className="stat-val">{adaptive ? fmt(adaptive.tdee) : '–'}</div>
            <div className="stat-lbl">Adaptive estimate</div>
          </div>
          <div className="stat">
            <div className="stat-val">{fmt(formula)}</div>
            <div className="stat-lbl">Formula estimate</div>
          </div>
        </div>
        <div className="muted small mo-gap-sm">
          {adaptive
            ? `Based on ${adaptive.completeDays} fully logged days, ${Math.round(adaptive.confidence * 100)}% confidence. ${g.adaptive ? 'Your target uses it.' : 'Turn it on to use it.'}`
            : 'Needs 10+ fully logged days in the last 4 weeks and about 10 days of weigh-ins. Until then the formula is used.'}
        </div>
        <div className="mo-field-row mo-gap">
          <NumberField
            label="Daily calories override"
            value={g.calorieOverride}
            onChange={(v) => (v == null ? setGoal('calorieOverride', undefined) : v >= 800 && v <= 9000 && setGoal('calorieOverride', Math.round(v)))}
            suffix="kcal"
            placeholder={`Automatic (${fmt(auto.kcal)})`}
          />
          <ClearLink show={g.calorieOverride != null} onClear={() => setGoal('calorieOverride', undefined)} />
        </div>
        <div className="muted small">Leave empty to let Forkcast work it out from your goal.</div>
      </Card>

      <div className="section-label">Macros</div>
      <Card>
        <NumberField
          label={`Protein per ${imperial ? 'lb' : 'kg'} of body weight`}
          value={gPerUnit}
          onChange={(v) => v != null && v > 0 && setGoal('proteinGPerKg', imperial ? v / 0.4536 : v)}
          suffix={`g/${imperial ? 'lb' : 'kg'}`}
        />
        <input
          type="range"
          className="slant-range mo-range"
          min={1.2}
          max={3}
          step={0.1}
          value={g.proteinGPerKg}
          onChange={(e) => setGoal('proteinGPerKg', Number(e.target.value))}
          aria-label="Protein per body weight"
        />
        <div className="chips mo-wrap">
          {[1.6, 2.0, 2.2].map((p) => (
            <button key={p} className={`chip ${Math.abs(g.proteinGPerKg - p) < 0.01 ? 'on' : ''}`} onClick={() => setGoal('proteinGPerKg', p)}>
              {imperial ? `${fmt(p * 0.4536, 2)} g/lb` : `${fmt(p, 1)} g/kg`}
            </button>
          ))}
        </div>
        <div className="muted small mo-gap-sm">
          = {fmt(Math.round(g.proteinGPerKg * kg))} g a day at {fmt(kgToDisplay(kg, units), 1)} {weightUnit(units)}
          {g.proteinOverride != null ? ' (overridden below)' : ''}
        </div>
        <NumberField label="Fat, % of calories" value={g.fatPct} onChange={(v) => v != null && v >= 10 && v <= 60 && setGoal('fatPct', v)} suffix="%" />
        <div className="chips mo-wrap">
          {[20, 25, 28, 30, 35].map((p) => (
            <button key={p} className={`chip ${g.fatPct === p ? 'on' : ''}`} onClick={() => setGoal('fatPct', p)}>
              {p}%
            </button>
          ))}
        </div>
        <div className="field-label mo-label">Exact grams (optional)</div>
        <div className="grid3">
          <NumberField label="Protein" value={g.proteinOverride} onChange={(v) => setGoal('proteinOverride', v == null || v <= 0 ? undefined : Math.round(v))} suffix="g" placeholder={String(plain.protein)} />
          <NumberField label="Carbs" value={g.carbsOverride} onChange={(v) => setGoal('carbsOverride', v == null || v < 0 ? undefined : Math.round(v))} suffix="g" placeholder={String(plain.carbs)} />
          <NumberField label="Fat" value={g.fatOverride} onChange={(v) => setGoal('fatOverride', v == null || v <= 0 ? undefined : Math.round(v))} suffix="g" placeholder={String(plain.fat)} />
        </div>
        {(g.proteinOverride != null || g.carbsOverride != null || g.fatOverride != null) && (
          <button
            className="link"
            onClick={() =>
              setState((st) => {
                delete st.goals.proteinOverride
                delete st.goals.carbsOverride
                delete st.goals.fatOverride
              })
            }
          >
            Clear gram overrides
          </button>
        )}
        <div className="muted small">Empty fields are worked out automatically. Carbs fill whatever calories are left.</div>
      </Card>

      <div className="section-label">Weekly budget</div>
      <Card>
        <Toggle label="Bank calories for chosen days" sub="Eat a little less most days and more on the days you pick" value={g.weeklyBudget} onChange={(v) => setGoal('weeklyBudget', v)} />
        {g.weeklyBudget && (
          <>
            <div className="field-label mo-label">Bigger days</div>
            <div className="mo-weekdays">
              {WEEKDAYS.map((label, i) => (
                <button
                  key={i}
                  className={`mo-weekday ${g.bankDays.includes(i) ? 'on' : ''}`}
                  aria-label={DAY_NAMES[i]}
                  onClick={() =>
                    setState((st) => {
                      st.goals.bankDays = st.goals.bankDays.includes(i) ? st.goals.bankDays.filter((d) => d !== i) : [...st.goals.bankDays, i].sort()
                    })
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <NumberField label="Save on each other day" value={g.bankPerDay} onChange={(v) => v != null && v >= 0 && setGoal('bankPerDay', Math.round(v))} suffix="kcal" />
            <div className="chips mo-wrap">
              {[100, 150, 200, 300].map((n) => (
                <button key={n} className={`chip ${g.bankPerDay === n ? 'on' : ''}`} onClick={() => setGoal('bankPerDay', n)}>
                  {n}
                </button>
              ))}
            </div>
            {budgetActive ? (
              <div className="notice mo-gap-sm">
                Your normal target is {fmt(plain.kcal)} kcal. On the other {7 - banks} days you eat {fmt(plain.kcal - g.bankPerDay)} (−{g.bankPerDay}), which saves{' '}
                {fmt(g.bankPerDay * (7 - banks))} kcal a week. {dayList(g.bankDays)} {banks === 1 ? 'gets' : 'each get'} +{fmt((g.bankPerDay * (7 - banks)) / banks)}, so{' '}
                {fmt(plain.kcal + (g.bankPerDay * (7 - banks)) / banks)} kcal. Your weekly total stays the same.
              </div>
            ) : (
              <div className="notice mo-gap-sm">Pick between 1 and 6 bigger days for banking to kick in.</div>
            )}
          </>
        )}
      </Card>

      <div className="section-label">Exercise</div>
      <Card>
        <div className="field-label mo-label-top">Eat back exercise calories</div>
        <div className="chips mo-wrap">
          {[0, 25, 50, 75, 100].map((p) => (
            <button key={p} className={`chip ${g.eatBackExercisePct === p ? 'on' : ''}`} onClick={() => setGoal('eatBackExercisePct', p)}>
              {p}%
            </button>
          ))}
        </div>
        <div className="muted small">Trackers often overestimate burn, so 50% is a safe middle ground.</div>
      </Card>

      <div className="section-label">Daily habits</div>
      <Card>
        <NumberField
          label="Water goal"
          value={g.waterMl}
          onChange={(v) => v != null && v > 0 && setGoal('waterMl', Math.round(v))}
          suffix={imperial ? `ml · ${fmt(g.waterMl / 29.5735)} fl oz` : 'ml'}
        />
        <div className="chips mo-wrap">
          {[2000, 2500, 3000, 3500].map((n) => (
            <button key={n} className={`chip ${g.waterMl === n ? 'on' : ''}`} onClick={() => setGoal('waterMl', n)}>
              {fmt(n / 1000, 1)} L
            </button>
          ))}
        </div>
        <NumberField label="Steps goal" value={g.stepsGoal} onChange={(v) => v != null && v > 0 && setGoal('stepsGoal', Math.round(v))} suffix="steps" />
        <div className="chips mo-wrap">
          {[6000, 8000, 10000, 12000].map((n) => (
            <button key={n} className={`chip ${g.stepsGoal === n ? 'on' : ''}`} onClick={() => setGoal('stepsGoal', n)}>
              {fmt(n)}
            </button>
          ))}
        </div>
        <div className="field-label mo-label">Default fast length</div>
        <div className="chips mo-wrap">
          {[12, 14, 16, 18, 20, 24].map((h) => (
            <button key={h} className={`chip ${g.fastingHours === h ? 'on' : ''}`} onClick={() => setGoal('fastingHours', h)}>
              {h} h
            </button>
          ))}
        </div>
      </Card>
      <div className="muted small mo-foot-note">Changes save as you go.</div>
    </SheetPage>
  )
}

export function openProfile() {
  openSheet(<ProfileEditor />)
}

export function profileSummary(s: AppState): string {
  const p = s.profile
  const h = p.units === 'imperial' ? `${Math.floor(Math.round(p.heightCm / CM_PER_IN) / 12)} ft ${Math.round(p.heightCm / CM_PER_IN) % 12} in` : `${Math.round(p.heightCm)} cm`
  return `${p.sex === 'male' ? 'Male' : 'Female'} · ${age(s)} · ${h}`
}

function ProfileEditor() {
  const s = useAppState()
  const p = s.profile
  const imperial = p.units === 'imperial'
  const totalIn = Math.round(p.heightCm / CM_PER_IN)
  const ft = Math.floor(totalIn / 12)
  const inch = totalIn % 12
  const thisYear = new Date().getFullYear()

  const setHeightIn = (inches: number) => {
    if (inches >= 36 && inches <= 96) setState((st) => void (st.profile.heightCm = inches * CM_PER_IN))
  }

  return (
    <SheetPage title="Profile">
      <div className="card hero mo-sticky">
        <div className="mo-preview">
          <div className="mo-preview-main">
            <div className="label-xs">Maintenance</div>
            <div className="mo-preview-num">
              {fmt(staticTdee(s))}
              <span className="mo-unit">kcal</span>
            </div>
          </div>
          <div className="mo-preview-side">
            <div className="stat">
              <div className="stat-val">{fmt(bmr(s))}</div>
              <div className="stat-lbl">BMR kcal</div>
            </div>
            <div className="stat">
              <div className="stat-val">{age(s)}</div>
              <div className="stat-lbl">Age</div>
            </div>
          </div>
        </div>
      </div>
      <div className="muted small mo-foot-note">BMR is roughly what you burn at rest. Maintenance adds your activity level, using the Mifflin-St Jeor formula and your latest weight.</div>

      <Card>
        <div className="field-label mo-label-top">Sex</div>
        <Segmented
          value={p.sex}
          options={[
            { value: 'male', label: 'Male' },
            { value: 'female', label: 'Female' },
          ]}
          onChange={(v) => setState((st) => void (st.profile.sex = v))}
        />
        <div className="mo-gap" />
        <NumberField
          label="Birth year"
          value={p.birthYear}
          onChange={(v) => v != null && v >= 1920 && v <= thisYear - 10 && setState((st) => void (st.profile.birthYear = Math.round(v)))}
        />
        {imperial ? (
          <div className="grid2">
            <NumberField label="Height" value={ft} suffix="ft" onChange={(v) => v != null && setHeightIn(Math.round(v) * 12 + inch)} />
            <NumberField label=" " value={inch} suffix="in" onChange={(v) => v != null && v < 12 && setHeightIn(ft * 12 + Math.round(v))} />
          </div>
        ) : (
          <NumberField
            label="Height"
            value={p.heightCm}
            suffix="cm"
            onChange={(v) => v != null && v >= 90 && v <= 245 && setState((st) => void (st.profile.heightCm = v))}
          />
        )}
        <div className="field-label mo-label-top">Units</div>
        <Segmented
          value={p.units}
          options={[
            { value: 'imperial', label: 'lb / ft' },
            { value: 'metric', label: 'kg / cm' },
          ]}
          onChange={(v) => setState((st) => void (st.profile.units = v))}
        />
      </Card>

      <div className="section-label">Activity level</div>
      <Card>
        {ACTIVITY_LEVELS.map((a, i) => (
          <div key={a.value} className={`row tappable mo-pick ${p.activity === a.value ? 'on' : ''}`} aria-current={p.activity === a.value ? 'true' : undefined} onClick={() => setState((st) => void (st.profile.activity = a.value))}>
            <span className="idx">{String(i + 1).padStart(2, '0')}</span>
            <div className="row-main">
              <div className="row-title">{a.label}</div>
              <div className="row-sub">{a.sub}</div>
            </div>
            <span className="mo-check" aria-hidden="true" />
          </div>
        ))}
      </Card>
      <div className="muted small mo-foot-note">Changes save as you go and update your targets right away.</div>
    </SheetPage>
  )
}
