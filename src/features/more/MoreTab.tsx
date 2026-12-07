import { THEMES } from '../../ui/theme'
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import './more.css'
import { useAppState } from '../../store'
import { targetFor } from '../../calc'
import { formatDuration } from '../../dates'
import { fmt } from '../../nutrients'
import { Card } from '../../ui/kit'
import { IconChevronRight, IconClock, IconStar } from '../../ui/icons'
import { goalSummary, openGoals, openProfile, profileSummary } from './goals'
import { openFasting } from './fasting'
import { healthSummary, openHealthImport } from './health'
import { myFoodsSummary, openMyFoods } from './foods'
import { backupLabel, isStandalone, needsBackup, openAbout, openBackup, openHomeScreenHelp, openSettings } from './settings'

function Glyph(props: { children: ReactNode }) {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {props.children}
    </svg>
  )
}

const IconTarget = () => (
  <Glyph>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1" />
  </Glyph>
)

const IconUser = () => (
  <Glyph>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
  </Glyph>
)

const IconHeart = () => (
  <Glyph>
    <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />
  </Glyph>
)

const IconGear = () => (
  <Glyph>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </Glyph>
)

const IconArchive = () => (
  <Glyph>
    <rect x="3" y="4" width="18" height="5" rx="1" />
    <path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4" />
  </Glyph>
)

const IconPhone = () => (
  <Glyph>
    <rect x="6" y="2" width="12" height="20" rx="3" />
    <path d="M11 18h2" />
  </Glyph>
)

const IconInfo = () => (
  <Glyph>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v6M12 7.5v.5" />
  </Glyph>
)

function MoreRow(props: { n: number; icon: ReactNode; tint: string; title: string; sub?: ReactNode; onClick: () => void }) {
  return (
    <div className="row tappable mo-row" onClick={props.onClick} role="button">
      <span className="idx mo-row-idx">{String(props.n).padStart(2, '0')}</span>
      <span className="mo-icon" style={{ '--tint': props.tint } as CSSProperties}>
        {props.icon}
      </span>
      <div className="row-main">
        <div className="row-title">{props.title}</div>
        {props.sub && <div className="row-sub">{props.sub}</div>}
      </div>
      <span className="mo-chev">
        <IconChevronRight />
      </span>
    </div>
  )
}

export default function MoreTab() {
  const s = useAppState()
  const t = useMemo(() => targetFor(s), [s])
  const active = s.fasting.active
  const [now, setNow] = useState(() => Date.now())
  const [standalone] = useState(isStandalone)

  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [active])

  const fastSub = active ? `Fasting ${formatDuration(Math.max(0, now - active.start))} of ${active.targetHours} h` : `${s.goals.fastingHours} h target · ${s.fasting.history.length} done`

  return (
    <div className="screen">
      <div className="screen-title">
        <h1>More</h1>
      </div>

      {needsBackup(s) && (
        <button className="notice mo-alert" onClick={openBackup}>
          <span className="mo-alert-icon">
            <IconArchive />
          </span>
          <span className="mo-alert-text">
            <span className="mo-alert-title">Back up your data</span>
            <span className="mo-alert-sub">It only lives on this phone.</span>
          </span>
          <span className="mo-chev">
            <IconChevronRight />
          </span>
        </button>
      )}

      <div className="section-label">Your plan</div>
      <Card className="mo-menu">
        <MoreRow n={1} icon={<IconTarget />} tint="var(--accent)" title="Goals & targets" sub={`${goalSummary(s)} · ${fmt(t.kcal)} kcal today`} onClick={openGoals} />
        <MoreRow n={2} icon={<IconUser />} tint="var(--protein)" title="Profile" sub={profileSummary(s)} onClick={openProfile} />
        <MoreRow n={3} icon={<IconClock />} tint="var(--warn)" title="Fasting timer" sub={fastSub} onClick={openFasting} />
      </Card>

      <div className="section-label">Data</div>
      <Card className="mo-menu">
        <MoreRow n={1} icon={<IconHeart />} tint="var(--bad)" title="Apple Health import" sub={healthSummary(s)} onClick={openHealthImport} />
        <MoreRow n={2} icon={<IconStar />} tint="var(--carbs)" title="My foods & meals" sub={myFoodsSummary(s)} onClick={openMyFoods} />
        <MoreRow n={3} icon={<IconArchive />} tint="var(--good)" title="Backup & restore" sub={backupLabel(s.settings.lastBackupAt)} onClick={openBackup} />
      </Card>

      <div className="section-label">App</div>
      <Card className="mo-menu">
        <MoreRow
          n={1}
          icon={<IconGear />}
          tint="var(--ice)"
          title="Settings"
          sub={`${THEMES.find((t) => t.value === s.settings.theme)?.label ?? 'Moonlight'} theme · ${s.profile.units === 'imperial' ? 'lb / ft' : 'kg / cm'}`}
          onClick={openSettings}
        />
        {!standalone && <MoreRow n={2} icon={<IconPhone />} tint="var(--water)" title="Add to Home Screen" sub="Get the full-screen app" onClick={openHomeScreenHelp} />}
        <MoreRow n={standalone ? 2 : 3} icon={<IconInfo />} tint="var(--muted)" title="About & data sources" sub="Version 1.0" onClick={openAbout} />
      </Card>
      <div className="mo-foot-note mo-center mo-caps">All your data stays on this device.</div>
    </div>
  )
}
