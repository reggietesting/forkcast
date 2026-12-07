import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from './store'
import { useSheets, useToast } from './ui/nav'
import { IconInsights, IconMore, IconPlan, IconProgress, IconToday } from './ui/icons'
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
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      const light = theme === 'light' || (theme === 'system' && mq.matches)
      document.documentElement.dataset.theme = light ? 'light' : 'dark'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#f3f3f6' : '#0f1115')
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

export default function App() {
  useTheme()
  const onboarded = useStore((s) => s.onboarded)
  const [tab, setTab] = useState<TabKey>('today')
  const sheets = useSheets()
  const toast = useToast()

  if (!onboarded) return <Onboarding />

  return (
    <div className="app">
      {tab === 'today' && <Diary />}
      {tab === 'progress' && <ProgressTab />}
      {tab === 'insights' && <InsightsTab />}
      {tab === 'plan' && <PlanTab />}
      {tab === 'more' && <MoreTab />}
      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.key} className={`tab ${tab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>
            {t.icon}
            {t.label}
          </button>
        ))}
      </nav>
      {sheets.map((s) => (
        <div key={s.id} className={`sheet-layer ${s.overlay ? 'overlay' : ''} ${s.closing ? 'closing' : ''}`}>
          {s.node}
        </div>
      ))}
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
