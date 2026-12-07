import { useState } from 'react'
import { openSheet, closeSheet } from './nav'

export type Action = { label: string; danger?: boolean; run: () => void }

function ActionSheet(props: { title?: string; actions: Action[] }) {
  const [closing, setClosing] = useState(false)
  const close = (after?: () => void) => {
    setClosing(true)
    closeSheet()
    if (after) window.setTimeout(after, 0)
  }
  return (
    <div className="action-backdrop" onClick={() => close()} style={{ opacity: closing ? 0 : 1 }}>
      <div className="action-panel" onClick={(e) => e.stopPropagation()}>
        <div className="action-group">
          {props.title && <div className="action-title">{props.title}</div>}
          {props.actions.map((a) => (
            <button key={a.label} className={`action-item ${a.danger ? 'danger' : ''}`} onClick={() => close(a.run)}>
              {a.label}
            </button>
          ))}
        </div>
        <button className="action-item cancel" onClick={() => close()}>
          Cancel
        </button>
      </div>
    </div>
  )
}

export function openActions(title: string | undefined, actions: Action[]) {
  openSheet(<ActionSheet title={title} actions={actions} />, true)
}
