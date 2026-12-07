import { useEffect, useState } from 'react'
import { del, get, set } from 'idb-keyval'
import type { AppState } from '../../types'
import { MotionPicker, ThemePicker } from '../../ui/theme'
import { ArtPicker } from '../../ui/art'
import { defaultState, getState, migrate, replaceState, saveNow, setState, useAppState } from '../../store'
import { today } from '../../dates'
import { fmt } from '../../nutrients'
import { Card, Row, Segmented, SheetPage, TextField, Toggle, confirmAction } from '../../ui/kit'
import { closeAllSheets, openSheet, toast } from '../../ui/nav'

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${fmt(n / 1024, 0)} KB`
  if (n < 1024 * 1024 * 1024) return `${fmt(n / 1024 / 1024, 1)} MB`
  return `${fmt(n / 1024 / 1024 / 1024, 2)} GB`
}

export function backupLabel(at?: number): string {
  if (!at) return 'Never backed up'
  const days = Math.floor((Date.now() - at) / 86400000)
  const date = new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: days > 300 ? 'numeric' : undefined })
  if (days < 1) return `Last backup today`
  if (days < 2) return `Last backup yesterday`
  return `Last backup ${date} (${days} days ago)`
}

export function needsBackup(s: AppState): boolean {
  return !s.settings.lastBackupAt || Date.now() - s.settings.lastBackupAt > 14 * 86400000
}

export function openSettings() {
  openSheet(<SettingsSheet />)
}

function SettingsSheet() {
  const s = useAppState()
  const [usage, setUsage] = useState<{ used?: number; quota?: number; persisted?: boolean } | null>(null)

  const loadStorage = async () => {
    const out: { used?: number; quota?: number; persisted?: boolean } = {}
    try {
      const e = await navigator.storage?.estimate?.()
      if (e) {
        out.used = e.usage
        out.quota = e.quota
      }
    } catch {
      out.used = undefined
    }
    try {
      out.persisted = await navigator.storage?.persisted?.()
    } catch {
      out.persisted = undefined
    }
    setUsage(out)
  }

  useEffect(() => {
    loadStorage()
  }, [])

  const askPersist = async () => {
    try {
      const ok = await navigator.storage?.persist?.()
      toast(ok ? 'Storage is now protected' : 'Safari decides this on its own; adding to the Home Screen helps')
    } catch {
      toast('Not supported on this browser')
    }
    loadStorage()
  }

  return (
    <SheetPage title="Settings">
      <div className="section-label">Theme</div>
      <Card>
        <ThemePicker />
      </Card>

      <div className="section-label">Transitions</div>
      <Card>
        <MotionPicker />
        <div className="muted small mo-gap-sm">Full plays the screen wipe between tabs. Quick keeps the slide-ins without the wipe. Off turns motion down to a minimum.</div>
      </Card>

      <div className="section-label">Your art</div>
      <Card>
        <ArtPicker />
      </Card>

      <div className="section-label">Units</div>
      <Card>
        <Segmented
          value={s.profile.units}
          options={[
            { value: 'imperial', label: 'lb / ft' },
            { value: 'metric', label: 'kg / cm' },
          ]}
          onChange={(v) => setState((st) => void (st.profile.units = v))}
        />
        <div className="muted small mo-gap-sm">Everything is stored the same way underneath, so you can switch any time.</div>
      </Card>

      <div className="section-label">USDA brand search</div>
      <Card>
        <TextField label="Your USDA API key (optional)" value={s.settings.usdaKey} onChange={(v) => setState((st) => void (st.settings.usdaKey = v.trim()))} placeholder="Uses the shared key" />
        <div className="muted small">
          Brand search uses the USDA’s free shared key, which is limited to a few searches an hour. Get your own free key (it takes a minute) at{' '}
          <a className="mo-a" href="https://fdc.nal.usda.gov/api-key-signup" target="_blank" rel="noreferrer">
            fdc.nal.usda.gov/api-key-signup
          </a>{' '}
          and paste it here.
        </div>
        {s.settings.usdaKey && <div className="pill good mo-gap-sm">Using your own key</div>}
      </Card>

      <div className="section-label">Storage</div>
      <Card>
        <Row
          title="Space used"
          right={<span className="num mo-val">{usage?.used != null ? fmtBytes(usage.used) : usage ? 'Unknown' : '…'}</span>}
          sub={usage?.quota ? `of about ${fmtBytes(usage.quota)} available` : undefined}
        />
        <Row
          title="Protected from clean-up"
          sub="When on, Safari won’t clear Forkcast’s data to free up space"
          right={
            usage?.persisted == null ? (
              <span className="muted">Unknown</span>
            ) : usage.persisted ? (
              <span className="pill good">Yes</span>
            ) : (
              <button className="pill warn" onClick={askPersist}>
                No · Ask
              </button>
            )
          }
        />
        <Row title="Diary entries" right={<span className="num mo-val">{fmt(s.diary.length)}</span>} />
        <Row title="Weigh-ins" right={<span className="num mo-val">{fmt(s.weights.length)}</span>} />
        <Row title="Progress photos" right={<span className="num mo-val">{fmt(s.photos.length)}</span>} />
      </Card>
    </SheetPage>
  )
}

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(b)
  })
}

async function buildBackup(includePhotos: boolean): Promise<File> {
  const state = getState()
  const photos: Record<string, string> = {}
  if (includePhotos) {
    for (const p of state.photos) {
      const blob = await get<Blob>('photo:' + p.id)
      if (blob) photos[p.id] = await blobToDataUrl(blob)
    }
  }
  const json = JSON.stringify({ app: 'forkcast', exportedAt: Date.now(), state, photos })
  return new File([json], `forkcast-backup-${today()}.json`, { type: 'application/json' })
}

function download(file: File) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10000)
}

function markBackedUp() {
  setState((s) => {
    s.settings.lastBackupAt = Date.now()
  })
  saveNow()
}

export function openBackup() {
  openSheet(<BackupSheet />)
}

type BackupFile = { app: string; exportedAt?: number; state: Partial<AppState>; photos?: Record<string, string> }

function BackupSheet() {
  const s = useAppState()
  const [withPhotos, setWithPhotos] = useState(true)
  const [sizes, setSizes] = useState<{ state: number; photos: number } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [ready, setReady] = useState<File | null>(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const st = getState()
      const stateBytes = new Blob([JSON.stringify(st)]).size
      let photoBytes = 0
      for (const p of st.photos) {
        const blob = await get<Blob>('photo:' + p.id)
        if (blob) photoBytes += Math.ceil((blob.size * 4) / 3)
      }
      if (alive) setSizes({ state: stateBytes, photos: photoBytes })
    })().catch(() => alive && setSizes({ state: 0, photos: 0 }))
    return () => {
      alive = false
    }
  }, [s.photos.length])

  const deliver = async (file: File) => {
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Forkcast backup' })
        setReady(null)
        markBackedUp()
        toast('Backup saved')
      } catch (e) {
        const name = (e as Error)?.name
        if (name === 'AbortError') {
          setReady(file)
          toast('Backup not saved')
        } else if (name === 'NotAllowedError') {
          setReady(file)
          toast('Tap “Save backup file” to finish')
        } else {
          download(file)
          setReady(null)
          markBackedUp()
        }
      }
    } else {
      download(file)
      setReady(null)
      markBackedUp()
      toast('Backup downloaded')
    }
  }

  const exportNow = async () => {
    setBusy('Preparing backup…')
    try {
      const file = await buildBackup(withPhotos)
      setBusy(null)
      await deliver(file)
    } catch {
      setBusy(null)
      toast('Couldn’t create the backup')
    }
  }

  const restore = async (file: File) => {
    let data: BackupFile
    try {
      data = JSON.parse(await file.text())
    } catch {
      toast('That file isn’t a Forkcast backup')
      return
    }
    if (!data || data.app !== 'forkcast' || !data.state || typeof data.state !== 'object') {
      toast('That file isn’t a Forkcast backup')
      return
    }
    const when = data.exportedAt ? new Date(data.exportedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'an unknown date'
    const days = new Set((data.state.diary ?? []).map((e) => e.date)).size
    if (!confirmAction(`This replaces everything on this phone with the backup from ${when} (${days} days of food, ${(data.state.weights ?? []).length} weigh-ins). Continue?`)) return
    setBusy('Restoring…')
    try {
      const next = migrate(data.state)
      for (const [id, url] of Object.entries(data.photos ?? {})) {
        if (typeof url !== 'string' || !url.startsWith('data:')) continue
        const blob = await fetch(url).then((r) => r.blob())
        await set('photo:' + id, blob)
      }
      const keep = new Set(next.photos.map((p) => p.id))
      for (const p of getState().photos) if (!keep.has(p.id)) await del('photo:' + p.id)
      replaceState(next)
      await saveNow()
      toast('Backup restored')
    } catch {
      toast('Restore failed. Your data wasn’t changed.')
    } finally {
      setBusy(null)
    }
  }

  const resetAll = async () => {
    if (!confirmAction('Erase all Forkcast data on this phone? Your diary, weights, photos, foods and settings will be deleted.')) return
    if (!confirmAction('Are you sure? This can’t be undone unless you have a backup.')) return
    const ids = getState().photos.map((p) => p.id)
    for (const id of ids) await del('photo:' + id).catch(() => {})
    closeAllSheets()
    replaceState(defaultState())
    await saveNow()
  }

  const total = sizes ? sizes.state + (withPhotos ? sizes.photos : 0) : 0

  return (
    <SheetPage title="Backup & restore">
      <div className={`notice ${needsBackup(s) ? 'mo-err' : 'mo-ok'}`}>
        {backupLabel(s.settings.lastBackupAt)}. Your data only lives on this phone, so keep a copy in Files or iCloud Drive.
      </div>

      <div className="section-label">Back up</div>
      <Card className="hero">
        <Toggle
          label="Include progress photos"
          sub={s.photos.length ? `${s.photos.length} photo${s.photos.length === 1 ? '' : 's'}${sizes ? ` · about ${fmtBytes(sizes.photos)}` : ''}` : 'No photos yet'}
          value={withPhotos}
          onChange={setWithPhotos}
        />
        <div className="mo-size">
          <span className="label-xs">Estimated file size</span>
          <span className="num mo-val">{sizes ? fmtBytes(total) : '…'}</span>
        </div>
        <button className="btn primary block mo-gap" disabled={!!busy} onClick={exportNow}>
          {busy === 'Preparing backup…' ? busy : 'Back up now'}
        </button>
        {ready && (
          <button className="btn block mo-gap-sm" onClick={() => deliver(ready)}>
            Save backup file
          </button>
        )}
        <div className="muted small mo-gap-sm">On iPhone, choose “Save to Files” and pick iCloud Drive to keep it safe off the phone.</div>
      </Card>

      <div className="section-label">Restore</div>
      <Card>
        <label className={`btn block ${busy ? 'mo-disabled' : ''}`}>
          {busy === 'Restoring…' ? busy : 'Choose a backup file'}
          <input
            type="file"
            accept="application/json,.json"
            className="mo-file"
            disabled={!!busy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) restore(f)
            }}
          />
        </label>
        <div className="muted small mo-gap-sm">Restoring replaces everything currently on this phone.</div>
      </Card>

      <div className="section-label mo-danger-label">Danger zone</div>
      <Card className="mo-danger">
        <button className="btn danger block" onClick={resetAll}>
          Erase all data
        </button>
      </Card>
    </SheetPage>
  )
}

export function openHomeScreenHelp() {
  openSheet(<HomeScreenHelp />)
}

export function isStandalone(): boolean {
  return !!(navigator as Navigator & { standalone?: boolean }).standalone || window.matchMedia('(display-mode: standalone)').matches
}

function ShareGlyph() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="mo-glyph">
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  )
}

function HomeScreenHelp() {
  return (
    <SheetPage title="Add to Home Screen">
      <Card>
        <ol className="mo-steps">
          <li>
            Open Forkcast in <b>Safari</b> and tap the <b>Share</b> button <ShareGlyph /> in the toolbar.
          </li>
          <li>
            Scroll down and tap <b>Add to Home Screen</b>.
          </li>
          <li>
            Tap <b>Add</b>. Forkcast now has its own icon.
          </li>
        </ol>
      </Card>
      <Card title="Why bother?">
        <ul className="mo-list">
          <li>It opens full-screen, like a regular app.</li>
          <li>It works offline, including food search for the built-in foods.</li>
          <li>Safari is less likely to clear its data.</li>
        </ul>
        <div className="notice mo-gap">
          The Home Screen app keeps its data separately from Safari. Data you entered in a Safari tab won’t show up there, so back up first and restore inside the app if
          needed. Deleting the icon deletes its data too, so back up before removing it.
        </div>
      </Card>
    </SheetPage>
  )
}

export function openAbout() {
  openSheet(<About />)
}

function About() {
  return (
    <SheetPage title="About">
      <div className="mo-about-head">
        <div className="mo-about-logo">F</div>
        <h2>Forkcast</h2>
        <span className="pill accent">Version 1.0</span>
      </div>
      <Card title="Data sources">
        <Row
          title="USDA FoodData Central"
          sub="Public domain. Powers the built-in database of 12,605 foods (works offline) and the online branded food search."
        />
        <Row title="Open Food Facts" sub="Open database under the ODbL license. Used for barcode lookups and packaged foods." />
      </Card>
      <Card title="Your privacy">
        <div className="small mo-para">
          Everything you log stays on this phone. There’s no account and no server. The app only goes online to look up foods and barcodes, and those lookups don’t include
          anything about you.
        </div>
      </Card>
      <div className="muted small mo-foot-note">
        Calorie targets and estimates are rough guides based on common formulas and your own data. Forkcast isn’t medical advice.
      </div>
    </SheetPage>
  )
}
