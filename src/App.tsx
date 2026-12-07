import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { useStore } from './store'
import { useSheets, useToast } from './ui/nav'
import { IconInsights, IconMore, IconPlan, IconProgress, IconToday } from './ui/icons'
import { THEME_COLOR, triggerWipe, useWipeToken } from './ui/theme'
import { useArtUrl } from './ui/art'
import Diary from './screens/Diary'
import Onboarding from './screens/Onboarding'
import ProgressTab from './features/progress/ProgressTab'
import InsightsTab from './features/insights/InsightsTab'
import PlanTab from './features/plan/PlanTab'
import MoreTab from './features/more/MoreTab'

type TabKey = 'today' | 'progress' | 'insights' | 'plan' | 'more'

const TABS: { key: TabKey; label: string; icon: ReactNode }[] = [
  { key: 'today', label: 'Today', icon: <IconToday /> },
  { key: 'progress', label: 'Progress', icon: <IconProgress /> },
  { key: 'insights', label: 'Insights', icon: <IconInsights /> },
  { key: 'plan', label: 'Plan', icon: <IconPlan /> },
  { key: 'more', label: 'More', icon: <IconMore /> },
]

function useTheme() {
  const theme = useStore((s) => s.settings.theme)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
  }, [theme])
}

function Backdrop() {
  const custom = useArtUrl('bg')
  const dim = useStore((s) => s.settings.art.bgDim)
  const src = custom ?? new URL('bg-moon.webp', document.baseURI).href
  return (
    <div className="app-bg" style={{ '--scrim-strength': Math.min(1, 0.45 + dim) } as CSSProperties}>
      <div className="app-bg-img" style={{ backgroundImage: `url(${src})`, filter: custom ? 'none' : undefined, opacity: custom ? 1 : undefined }} />
      <div className="app-bg-streaks" />
    </div>
  )
}

function Portrait(props: { tab: string }) {
  const url = useArtUrl('portrait')
  const opacity = useStore((s) => s.settings.art.portraitOpacity)
  if (!url) return null
  return <div key={props.tab} className="portrait" style={{ backgroundImage: `url(${url})`, opacity }} />
}

function Wipe() {
  const token = useWipeToken()
  const motion = useStore((s) => s.settings.motion)
  if (!token || motion === 'off') return null
  return (
    <div key={token} className="wipe go">
      <i />
      <i />
      <i />
    </div>
  )
}

export default function App() {
  useTheme()
  const onboarded = useStore((s) => s.onboarded)
  const motion = useStore((s) => s.settings.motion)
  const [tab, setTab] = useState<TabKey>('today')
  const [shown, setShown] = useState<TabKey>('today')
  const sheets = useSheets()
  const toast = useToast()

  const go = (k: TabKey) => {
    if (k === tab) return
    setTab(k)
    if (motion === 'full') {
      triggerWipe()
      window.setTimeout(() => setShown(k), 330)
    } else setShown(k)
  }

  const index = TABS.findIndex((t) => t.key === tab)

  if (!onboarded)
    return (
      <div className={`app motion-${motion}`}>
        <Backdrop />
        <Onboarding />
        <Wipe />
      </div>
    )

  return (
    <div className={`app motion-${motion}`}>
      <Backdrop />
      <Portrait tab={shown} />
      {shown === 'today' && <Diary />}
      {shown === 'progress' && <ProgressTab />}
      {shown === 'insights' && <InsightsTab />}
      {shown === 'plan' && <PlanTab />}
      {shown === 'more' && <MoreTab />}
      <nav className="tabbar">
        <div className="tabbar-inner">
          <div className="tab-indicator" style={{ transform: `translateX(${index * 100}%)` }} />
          {TABS.map((t) => (
            <button key={t.key} className={`tab ${tab === t.key ? 'on' : ''}`} onClick={() => go(t.key)}>
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </nav>
      {sheets.map((s) => (
        <div key={s.id} className={`sheet-layer ${s.overlay ? 'overlay' : ''} ${s.closing ? 'closing' : ''}`}>
          {s.node}
        </div>
      ))}
      {toast && (
        <div key={toast} className="toast">
          {toast}
        </div>
      )}
      <Wipe />
    </div>
  )
}
