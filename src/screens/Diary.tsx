import { useMemo, useState } from 'react'
import type { Meal } from '../types'
import { useAppState, setState, uid } from '../store'
import { addDays, formatDay, fromKey, today } from '../dates'
import { MoonIcon, moonPhase, timeOfDay } from '../ui/theme'
import { dayEntries, dayIntake, exerciseFor, targetFor } from '../calc'
import { fmt, portionNutrients, describePortion, totalOf } from '../nutrients'
import { Card, Row, Ring, Progress, NumberField, TextField, SheetPage } from '../ui/kit'
import { openSheet, closeSheet, toast } from '../ui/nav'
import { openActions } from '../ui/actionsheet'
import { IconChevronLeft, IconChevronRight, IconPlus, IconDrop, IconFlame } from '../ui/icons'
import { openAddFood } from './AddFood'
import { FoodDetail, MEALS, MacroDots } from './FoodDetail'
import { addWater, copyYesterday, saveMealFrom, setDayFlag } from '../actions'
import { FastingChip } from '../features/more/fasting'
import { openWhatFits } from '../features/plan/whatFits'

export default function Diary() {
  const s = useAppState()
  const [date, setDate] = useState(today())
  const target = useMemo(() => targetFor(s, date), [s, date])
  const intake = useMemo(() => dayIntake(s, date), [s, date])
  const entries = useMemo(() => dayEntries(s, date), [s, date])
  const eaten = intake.kcal ?? 0
  const remaining = target.kcal - eaten
  const water = s.water[date] ?? 0
  const ex = exerciseFor(s, date)
  const health = s.health[date]
  const exercises = s.exercise.filter((e) => e.date === date)
  const flag = s.dayFlags[date]

  const dayMenu = () =>
    openActions(formatDay(date), [
      { label: 'Copy all of yesterday', run: () => (copyYesterday(date), toast('Copied yesterday')) },
      { label: flag === 'refeed' ? 'Remove refeed day' : 'Make this a refeed day', run: () => setDayFlag(date, flag === 'refeed' ? null : 'refeed') },
      { label: 'Start a diet break (7 days)', run: () => startDietBreak(date) },
      ...(flag === 'dietBreak' ? [{ label: 'End diet break from today', run: () => endDietBreak(date) }] : []),
      { label: s.notes[date] ? 'Edit note' : 'Add note', run: () => openSheet(<NoteEditor date={date} />) },
    ])

  return (
    <div className="screen">
      <div className="hud">
        <button className="hud-date" onClick={() => setDate(today())} onDoubleClick={dayMenu} aria-label="Jump to today">
          <span className="hud-day">{fromKey(date).getMonth() + 1}/{fromKey(date).getDate()}</span>
          <span className="hud-meta">
            <span className="hud-weekday">{fromKey(date).toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()}</span>
            <span className="hud-tod" style={{ display: 'block' }}>
              {date === today() ? timeOfDay() : formatDay(date)}
            </span>
          </span>
        </button>
        <div className="hud-right">
          <div className="hud-moon">
            <span className="hud-moon-name">{moonPhase(date).name}</span>
            <MoonIcon dateKey={date} size={40} />
          </div>
          <div className="hud-nav">
            <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">
              <IconChevronLeft />
            </button>
            <button className="icon-btn" onClick={dayMenu} aria-label="Day options">
              ⋯
            </button>
            <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">
              <IconChevronRight />
            </button>
          </div>
        </div>
      </div>

      <Card className="hero">
        <div className="summary">
          <Ring value={eaten} max={target.kcal} size={136} stroke={11} ticks>
            <div className="big-num" style={{ color: remaining < 0 ? 'var(--bad)' : undefined }}>
              {fmt(Math.abs(remaining))}
            </div>
            <div className="label-xs">{remaining < 0 ? 'over' : 'left'}</div>
          </Ring>
          <div className="summary-side">
            <MacroBar label="Protein" value={intake.protein ?? 0} max={target.protein} color="var(--protein)" />
            <MacroBar label="Carbs" value={intake.carbs ?? 0} max={target.carbs} color="var(--carbs)" />
            <MacroBar label="Fat" value={intake.fat ?? 0} max={target.fat} color="var(--fat)" />
          </div>
        </div>
        <div className="stat-grid" style={{ marginTop: 14 }}>
          <div className="stat">
            <div className="stat-val">{fmt(target.kcal)}</div>
            <div className="stat-lbl">Goal</div>
          </div>
          <div className="stat">
            <div className="stat-val">{fmt(eaten)}</div>
            <div className="stat-lbl">Eaten</div>
          </div>
          <div className="stat">
            <div className="stat-val">{fmt(ex)}</div>
            <div className="stat-lbl">Exercise</div>
          </div>
        </div>
        {(target.notes.length > 0 || flag) && (
          <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {target.notes.map((n) => (
              <span key={n} className="pill accent">
                {n}
              </span>
            ))}
          </div>
        )}
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button className="btn" onClick={() => openWhatFits(date)}>
            What fits?
          </button>
          <FastingChip />
        </div>
      </Card>

      {s.notes[date] && (
        <Card onClick={() => openSheet(<NoteEditor date={date} />)}>
          <div className="small">{s.notes[date]}</div>
        </Card>
      )}

      {MEALS.map((m, mi) => {
        const list = entries.filter((e) => e.meal === m.value)
        const n = totalOf(list)
        return (
          <Card
            key={m.value}
            title={
              <span>
                <span className="idx">0{mi + 1}</span>
                {m.label} <span className="muted num" style={{ fontSize: 18 }}>{list.length ? fmt(n.kcal) : ''}</span>
              </span>
            }
            right={
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <button className="link" style={{ padding: '0 8px' }} onClick={() => mealMenu(date, m.value, m.label)} aria-label={`${m.label} options`}>
                  ⋯
                </button>
                <button className="add-btn" onClick={() => openAddFood(date, m.value)}>
                  <IconPlus /> Add
                </button>
              </div>
            }
          >
            {list.map((e) => {
              const en = portionNutrients(e)
              return (
                <Row
                  key={e.id}
                  onClick={() => openSheet(<FoodDetail food={e.food} date={date} meal={e.meal} entry={e} />)}
                  title={e.food.name}
                  sub={
                    <>
                      {describePortion(e)} · <MacroDots n={en} />
                    </>
                  }
                  right={<span className="num">{fmt(en.kcal)}</span>}
                />
              )
            })}
            {!list.length && <div className="muted small">Nothing yet</div>}
          </Card>
        )
      })}

      <Card
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ color: 'var(--water)', display: 'inline-flex' }}>
              <IconDrop />
            </span>
            Water
          </span>
        }
        right={
          <span className="num muted small">
            {fmt(water)} / {fmt(s.goals.waterMl)} ml
          </span>
        }
      >
        <div className="water-cups" style={{ marginBottom: 10 }}>
          {Array.from({ length: Math.max(8, Math.ceil(s.goals.waterMl / 250)) }).map((_, i) => (
            <div key={i} className={`cup ${water >= (i + 1) * 250 ? 'full' : ''}`} onClick={() => addWater(date, water >= (i + 1) * 250 ? -250 : 250)} />
          ))}
        </div>
        <div className="btn-row">
          <button className="btn" onClick={() => addWater(date, -250)}>
            −250
          </button>
          <button className="btn" onClick={() => addWater(date, 250)}>
            +250 ml
          </button>
          <button className="btn" onClick={() => addWater(date, 500)}>
            +500 ml
          </button>
        </div>
      </Card>

      <Card
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ color: 'var(--accent)', display: 'inline-flex' }}>
              <IconFlame />
            </span>
            Exercise
          </span>
        }
        right={
          <button className="add-btn" onClick={() => openSheet(<ExerciseEditor date={date} />)}>
            <IconPlus /> Add
          </button>
        }
      >
        {health && (
          <Row
            title={`${fmt(health.steps)} steps`}
            sub={`From Apple Health${health.activeKcal ? ` · ${fmt(health.activeKcal)} active kcal` : ''}`}
            right={
              <span className={`pill ${(health.steps ?? 0) >= s.goals.stepsGoal ? 'good' : ''}`}>
                {Math.round(((health.steps ?? 0) / Math.max(1, s.goals.stepsGoal)) * 100)}%
              </span>
            }
          />
        )}
        {exercises.map((e) => (
          <Row
            key={e.id}
            title={e.name}
            sub={`${e.minutes} min`}
            right={<span className="num">{fmt(e.kcal)}</span>}
            onClick={() =>
              openActions(e.name, [
                {
                  label: 'Delete',
                  danger: true,
                  run: () =>
                    setState((st) => {
                      st.exercise = st.exercise.filter((x) => x.id !== e.id)
                    }),
                },
              ])
            }
          />
        ))}
        {!exercises.length && !health && <div className="muted small">Log workouts to earn back {s.goals.eatBackExercisePct}% of the calories burned.</div>}
      </Card>
    </div>
  )
}

function MacroBar(props: { label: string; value: number; max: number; color: string }) {
  return (
    <div>
      <div className="macro-line">
        <span style={{ fontWeight: 600 }}>{props.label}</span>
        <span className="num muted">
          {fmt(props.value)} / {fmt(props.max)} g
        </span>
      </div>
      <Progress value={props.value} max={props.max} color={props.color} />
    </div>
  )
}

function mealMenu(date: string, meal: Meal, label: string) {
  openActions(label, [
    { label: `Copy yesterday’s ${label.toLowerCase()}`, run: () => (copyYesterday(date, meal), toast('Copied')) },
    { label: 'Save as a one-tap meal', run: () => openSheet(<SaveMeal date={date} meal={meal} label={label} />) },
    {
      label: `Clear ${label.toLowerCase()}`,
      danger: true,
      run: () => {
        setState((s) => {
          s.diary = s.diary.filter((e) => !(e.date === date && e.meal === meal))
        })
      },
    },
  ])
}

function startDietBreak(date: string) {
  setState((s) => {
    for (let i = 0; i < 7; i++) s.dayFlags[addDays(date, i)] = 'dietBreak'
  })
  toast('Diet break: eating at maintenance for 7 days')
}

function endDietBreak(date: string) {
  setState((s) => {
    for (const k of Object.keys(s.dayFlags)) if (k >= date && s.dayFlags[k] === 'dietBreak') delete s.dayFlags[k]
  })
}

function SaveMeal(props: { date: string; meal: Meal; label: string }) {
  const s = useAppState()
  const items = s.diary.filter((e) => e.date === props.date && e.meal === props.meal)
  const [name, setName] = useState(`My ${props.label.toLowerCase()}`)
  return (
    <SheetPage
      title="Save meal"
      footer={
        <button
          className="btn primary block"
          disabled={!items.length || !name.trim()}
          onClick={() => {
            saveMealFrom(
              name.trim(),
              items.map((e) => ({ food: e.food, grams: e.grams, servingLabel: e.servingLabel, qty: e.qty })),
            )
            toast('Meal saved')
            closeSheet()
          }}
        >
          Save
        </button>
      }
    >
      <TextField label="Name" value={name} onChange={setName} autoFocus />
      <Card>
        {items.map((e) => (
          <Row key={e.id} title={e.food.name} sub={describePortion(e)} right={fmt(portionNutrients(e).kcal)} />
        ))}
        {!items.length && <div className="muted">Log something in this meal first.</div>}
      </Card>
    </SheetPage>
  )
}

function NoteEditor(props: { date: string }) {
  const s = useAppState()
  const [text, setText] = useState(s.notes[props.date] ?? '')
  return (
    <SheetPage
      title="Note"
      footer={
        <button
          className="btn primary block"
          onClick={() => {
            setState((st) => {
              if (text.trim()) st.notes[props.date] = text.trim()
              else delete st.notes[props.date]
            })
            closeSheet()
          }}
        >
          Save
        </button>
      }
    >
      <TextField multiline value={text} onChange={setText} placeholder="How did today go? Hunger, sleep, cravings…" />
    </SheetPage>
  )
}

const ACTIVITIES: { name: string; met: number }[] = [
  { name: 'Walking', met: 3.5 },
  { name: 'Running', met: 9.8 },
  { name: 'Cycling', met: 7.5 },
  { name: 'Weight training', met: 5 },
  { name: 'HIIT', met: 8 },
  { name: 'Swimming', met: 7 },
  { name: 'Yoga', met: 2.5 },
  { name: 'Sports', met: 7 },
]

function ExerciseEditor(props: { date: string }) {
  const s = useAppState()
  const [name, setName] = useState('Walking')
  const [minutes, setMinutes] = useState<number | undefined>(30)
  const [kcal, setKcal] = useState<number | undefined>()
  const kg = s.weights.length ? [...s.weights].sort((a, b) => (a.date < b.date ? 1 : -1))[0].kg : 75
  const met = ACTIVITIES.find((a) => a.name === name)?.met
  const estimate = met && minutes ? Math.round(((met - 1) * 3.5 * kg * minutes) / 200) : undefined
  const final = kcal ?? estimate
  return (
    <SheetPage
      title="Log exercise"
      footer={
        <button
          className="btn primary block"
          disabled={!final}
          onClick={() => {
            setState((st) => {
              st.exercise.push({ id: uid(), date: props.date, name: name || 'Exercise', minutes: minutes ?? 0, kcal: final ?? 0 })
            })
            toast('Exercise logged')
            closeSheet()
          }}
        >
          Log {final ? `${final} kcal` : ''}
        </button>
      }
    >
      <div className="chips" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
        {ACTIVITIES.map((a) => (
          <button key={a.name} className={`chip ${name === a.name ? 'on' : ''}`} onClick={() => setName(a.name)}>
            {a.name}
          </button>
        ))}
      </div>
      <TextField label="Activity" value={name} onChange={setName} />
      <div className="grid2">
        <NumberField label="Minutes" value={minutes} onChange={setMinutes} suffix="min" />
        <NumberField label="Calories burned" value={kcal} onChange={setKcal} suffix="kcal" placeholder={estimate ? String(estimate) : ''} />
      </div>
      <div className="muted small">Leave calories empty to use an estimate based on your weight. Only {s.goals.eatBackExercisePct}% is added to your goal, since trackers tend to overestimate.</div>
    </SheetPage>
  )
}
