import { useEffect, useState, type ReactNode } from 'react'
import { closeSheet } from './nav'

export function SheetPage(props: {
  title: string
  onClose?: () => void
  right?: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  const close = () => {
    props.onClose?.()
    closeSheet()
  }
  return (
    <div className="sheet-page">
      <header className="sheet-head">
        <button className="link" onClick={close}>
          Close
        </button>
        <h2>{props.title}</h2>
        <div className="sheet-right">{props.right}</div>
      </header>
      <div className="sheet-body">{props.children}</div>
      {props.footer && <div className="sheet-foot">{props.footer}</div>}
    </div>
  )
}

export function Card(props: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <section className={`card ${props.className ?? ''}`} onClick={props.onClick}>
      {(props.title || props.right) && (
        <div className="card-head">
          <h3>{props.title}</h3>
          {props.right}
        </div>
      )}
      {props.children}
    </section>
  )
}

export function Row(props: { title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <div className={`row ${props.onClick ? 'tappable' : ''} ${props.className ?? ''}`} onClick={props.onClick}>
      <div className="row-main">
        <div className="row-title">{props.title}</div>
        {props.sub && <div className="row-sub">{props.sub}</div>}
      </div>
      {props.right != null && <div className="row-right">{props.right}</div>}
    </div>
  )
}

export function Segmented<T extends string | number>(props: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented">
      {props.options.map((o) => (
        <button key={String(o.value)} className={o.value === props.value ? 'on' : ''} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function NumberField(props: {
  label?: ReactNode
  value: number | undefined
  onChange: (v: number | undefined) => void
  suffix?: string
  step?: number
  placeholder?: string
  autoFocus?: boolean
}) {
  const [text, setText] = useState(props.value == null ? '' : String(round(props.value)))
  useEffect(() => {
    const parsed = parseFloat(text)
    if (props.value == null ? text !== '' : Math.abs(parsed - props.value) > 1e-6 || Number.isNaN(parsed)) {
      setText(props.value == null ? '' : String(round(props.value)))
    }
  }, [props.value])
  return (
    <label className="field">
      {props.label && <span className="field-label">{props.label}</span>}
      <span className="field-input">
        <input
          inputMode="decimal"
          value={text}
          placeholder={props.placeholder}
          autoFocus={props.autoFocus}
          onChange={(e) => {
            const t = e.target.value.replace(',', '.')
            setText(t)
            const n = parseFloat(t)
            props.onChange(t.trim() === '' || Number.isNaN(n) ? undefined : n)
          }}
        />
        {props.suffix && <span className="suffix">{props.suffix}</span>}
      </span>
    </label>
  )
}

function round(n: number) {
  return Math.round(n * 100) / 100
}

export function TextField(props: { label?: ReactNode; value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean; multiline?: boolean }) {
  return (
    <label className="field">
      {props.label && <span className="field-label">{props.label}</span>}
      <span className="field-input">
        {props.multiline ? (
          <textarea value={props.value} placeholder={props.placeholder} onChange={(e) => props.onChange(e.target.value)} rows={5} />
        ) : (
          <input value={props.value} placeholder={props.placeholder} autoFocus={props.autoFocus} onChange={(e) => props.onChange(e.target.value)} />
        )}
      </span>
    </label>
  )
}

export function Toggle(props: { label: ReactNode; sub?: ReactNode; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="row toggle-row">
      <div className="row-main">
        <div className="row-title">{props.label}</div>
        {props.sub && <div className="row-sub">{props.sub}</div>}
      </div>
      <input type="checkbox" className="switch" checked={props.value} onChange={(e) => props.onChange(e.target.checked)} />
    </label>
  )
}

export function Progress(props: { value: number; max: number; color?: string; over?: 'bad' | 'ok' }) {
  const pct = props.max > 0 ? Math.min(100, (props.value / props.max) * 100) : 0
  const over = props.value > props.max && props.over === 'bad'
  return (
    <div className="progress">
      <div className="progress-fill" style={{ width: `${pct}%`, background: over ? 'var(--bad)' : props.color ?? 'var(--accent)' }} />
    </div>
  )
}

export function Ring(props: { value: number; max: number; size?: number; stroke?: number; color?: string; ticks?: boolean; children?: ReactNode }) {
  const size = props.size ?? 150
  const stroke = props.stroke ?? 12
  const pad = props.ticks ? 7 : 0
  const r = (size - stroke) / 2 - pad
  const c = 2 * Math.PI * r
  const frac = props.max > 0 ? Math.min(1, props.value / props.max) : 0
  const over = props.value > props.max
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        {props.ticks &&
          Array.from({ length: 48 }).map((_, i) => {
            const a = (i / 48) * Math.PI * 2 - Math.PI / 2
            const r1 = size / 2 - 1
            const r2 = size / 2 - (i % 4 === 0 ? 6 : 3)
            const lit = i / 48 <= frac && frac > 0
            return (
              <line
                key={i}
                x1={size / 2 + Math.cos(a) * r1}
                y1={size / 2 + Math.sin(a) * r1}
                x2={size / 2 + Math.cos(a) * r2}
                y2={size / 2 + Math.sin(a) * r2}
                stroke={lit ? 'var(--accent)' : 'var(--line)'}
                strokeWidth={i % 4 === 0 ? 2 : 1}
              />
            )
          })}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        <circle
          opacity={frac > 0 ? 1 : 0}
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={over ? 'var(--bad)' : props.color ?? 'var(--accent)'}
          strokeWidth={stroke}
          strokeDasharray={`${c * frac} ${c}`}
          strokeLinecap="butt"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="ring-center">{props.children}</div>
    </div>
  )
}

export function Empty(props: { title: string; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-title">{props.title}</div>
      {props.sub && <div className="empty-sub">{props.sub}</div>}
      {props.action}
    </div>
  )
}

export function Chip(props: { children: ReactNode; on?: boolean; onClick?: () => void }) {
  return (
    <button className={`chip ${props.on ? 'on' : ''}`} onClick={props.onClick}>
      {props.children}
    </button>
  )
}

export function confirmAction(text: string): boolean {
  return window.confirm(text)
}
