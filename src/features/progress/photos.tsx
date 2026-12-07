import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { del, get, set } from 'idb-keyval'
import type { PhotoPose, ProgressPhoto } from '../../types'
import { useAppState, setState, uid } from '../../store'
import { daysBetween, formatDay, formatShort, today } from '../../dates'
import { kgToDisplay, trendAt, trendSeries, weightUnit, type TrendPoint } from '../../calc'
import { Card, Empty, Segmented, SheetPage, confirmAction } from '../../ui/kit'
import { closeSheet, openSheet, toast } from '../../ui/nav'
import { DateField, dateWithYear, signed } from './shared'

const POSES: { value: PhotoPose; label: string }[] = [
  { value: 'front', label: 'Front' },
  { value: 'side', label: 'Side' },
  { value: 'back', label: 'Back' },
]

function poseLabel(p: PhotoPose): string {
  return POSES.find((x) => x.value === p)?.label ?? p
}

function sortPhotos(list: ProgressPhoto[]): ProgressPhoto[] {
  return [...list].sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1))
}

function usePhotoUrl(id: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!id) return
    let alive = true
    let made: string | undefined
    get<Blob>('photo:' + id)
      .then((blob) => {
        if (!alive || !blob) return
        made = URL.createObjectURL(blob)
        setUrl(made)
      })
      .catch(() => {})
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
      setUrl(undefined)
    }
  }, [id])
  return url
}

async function downscale(file: File): Promise<Blob> {
  const src = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = src
    await img.decode()
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * scale))
    const h = Math.max(1, Math.round(img.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, w, h)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.82))
  } finally {
    URL.revokeObjectURL(src)
  }
}

export function PhotosCard(props: { series: TrendPoint[] }) {
  const s = useAppState()
  const [filter, setFilter] = useState<PhotoPose | 'all'>('all')
  const photos = useMemo(() => sortPhotos(s.photos).reverse(), [s.photos])
  const shown = filter === 'all' ? photos : photos.filter((p) => p.pose === filter)
  const add = () => openSheet(<AddPhoto />)
  const canCompare = photos.length >= 2

  return (
    <Card
      title="Progress photos"
      right={
        photos.length ? (
          <button className="link" onClick={add}>
            Add
          </button>
        ) : undefined
      }
    >
      {!photos.length ? (
        <Empty
          title="See what the scale can’t"
          sub="Take photos in the same spot, light and pose every few weeks. They stay on this phone."
          action={
            <button className="btn primary" onClick={add}>
              Add photo
            </button>
          }
        />
      ) : (
        <>
          <div className="chips pg-range">
            <button className={`chip ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>
              All
            </button>
            {POSES.map((p) => (
              <button key={p.value} className={`chip ${filter === p.value ? 'on' : ''}`} onClick={() => setFilter(p.value)}>
                {p.label}
              </button>
            ))}
          </div>
          {shown.length ? (
            <div className="pg-photo-grid">
              {shown.map((p) => (
                <Thumb key={p.id} photo={p} onClick={() => openSheet(<PhotoViewer id={p.id} series={props.series} />)} />
              ))}
            </div>
          ) : (
            <div className="muted small pg-gap">No {filter} photos yet.</div>
          )}
          {canCompare && (
            <button className="btn block pg-gap-top" onClick={() => openSheet(<CompareSheet initialPose={filter === 'all' ? undefined : filter} />)}>
              Compare photos
            </button>
          )}
        </>
      )}
    </Card>
  )
}

function Thumb(props: { photo: ProgressPhoto; onClick?: () => void; selected?: boolean; small?: boolean }) {
  const url = usePhotoUrl(props.photo.id)
  return (
    <button className={`pg-thumb ${props.selected ? 'on' : ''} ${props.small ? 'small' : ''}`} onClick={props.onClick} aria-label={`${poseLabel(props.photo.pose)} photo, ${formatDay(props.photo.date)}`}>
      <span className="pg-thumb-frame">
        {url ? <img src={url} alt="" draggable={false} /> : <span className="pg-thumb-blank" />}
        <span className="pg-thumb-cap">{formatShort(props.photo.date)}</span>
      </span>
    </button>
  )
}

function AddPhoto() {
  const [pose, setPose] = useState<PhotoPose>('front')
  const [date, setDate] = useState(today())
  const [blob, setBlob] = useState<Blob>()
  const [preview, setPreview] = useState<string>()
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )

  const pick = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      const b = await downscale(file)
      setBlob(b)
      setPreview(URL.createObjectURL(b))
    } catch {
      toast('Couldn’t read that photo')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const save = async () => {
    if (!blob) return
    setBusy(true)
    const id = uid()
    try {
      await set('photo:' + id, blob)
      setState((s) => {
        s.photos.push({ id, date, pose })
      })
      toast('Photo saved')
      closeSheet()
    } catch {
      setBusy(false)
      toast('Couldn’t save the photo. Storage may be full.')
    }
  }

  return (
    <SheetPage
      title="Add photo"
      footer={
        <button className="btn primary block" disabled={!blob || busy} onClick={save}>
          Save photo
        </button>
      }
    >
      <div className="field">
        <span className="field-label">Pose</span>
        <Segmented value={pose} options={POSES} onChange={setPose} />
      </div>
      <DateField label="Date" value={date} onChange={setDate} />
      <input ref={input} type="file" accept="image/*" className="pg-file" onChange={(e) => pick(e.target.files?.[0])} />
      {preview ? (
        <div className="pg-preview">
          <img src={preview} alt="" />
        </div>
      ) : null}
      <button className="btn block" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Working…' : preview ? 'Choose a different photo' : 'Take or choose a photo'}
      </button>
      <div className="muted small pg-gap-top">Same spot, same light, same time of day makes comparisons honest. Photos are resized and kept only on this phone.</div>
    </SheetPage>
  )
}

function PhotoViewer(props: { id: string; series: TrendPoint[] }) {
  const s = useAppState()
  const photo = s.photos.find((p) => p.id === props.id)
  const url = usePhotoUrl(props.id)
  if (!photo) return <SheetPage title="Photo">{null}</SheetPage>
  const units = s.profile.units
  const w = trendAt(props.series, photo.date)

  const remove = async () => {
    if (!confirmAction('Delete this photo? This can’t be undone.')) return
    await del('photo:' + photo.id).catch(() => {})
    setState((st) => {
      st.photos = st.photos.filter((p) => p.id !== photo.id)
    })
    toast('Photo deleted')
    closeSheet()
  }

  return (
    <SheetPage
      title={formatDay(photo.date)}
      right={
        <button className="link danger-link" onClick={remove}>
          Delete
        </button>
      }
    >
      <div className="pg-viewer">
        <div className="pg-viewer-frame">{url ? <img src={url} alt={`${poseLabel(photo.pose)} photo`} /> : <div className="loading">Loading…</div>}</div>
      </div>
      <div className="pg-viewer-meta">
        <span className="pill accent">{poseLabel(photo.pose)}</span>
        <span className="label-xs">{dateWithYear(photo.date)}</span>
        {w != null && (
          <span className="pg-viewer-w">
            Trend {kgToDisplay(w, units).toFixed(1)} {weightUnit(units)}
          </span>
        )}
      </div>
    </SheetPage>
  )
}

function CompareSheet(props: { initialPose?: PhotoPose }) {
  const s = useAppState()
  const units = s.profile.units
  const unit = weightUnit(units)
  const series = useMemo(() => trendSeries(s), [s.weights])
  const all = useMemo(() => sortPhotos(s.photos), [s.photos])
  const defaultPose = useMemo<PhotoPose | 'all'>(() => {
    if (props.initialPose && all.filter((p) => p.pose === props.initialPose).length >= 2) return props.initialPose
    let best: PhotoPose | 'all' = 'all'
    let n = 1
    for (const p of POSES) {
      const c = all.filter((x) => x.pose === p.value).length
      if (c > n) {
        n = c
        best = p.value
      }
    }
    return best
  }, [])
  const [pose, setPose] = useState<PhotoPose | 'all'>(defaultPose)
  const list = pose === 'all' ? all : all.filter((p) => p.pose === pose)
  const [aId, setA] = useState(list[0]?.id)
  const [bId, setB] = useState(list[list.length - 1]?.id)
  const [mode, setMode] = useState<'slider' | 'side'>('slider')

  const changePose = (p: PhotoPose | 'all') => {
    setPose(p)
    const l = p === 'all' ? all : all.filter((x) => x.pose === p)
    setA(l[0]?.id)
    setB(l[l.length - 1]?.id)
  }

  const a = all.find((p) => p.id === aId)
  const b = all.find((p) => p.id === bId)
  const wa = a ? trendAt(series, a.date) : undefined
  const wb = b ? trendAt(series, b.date) : undefined
  const poseOptions = [{ value: 'all' as const, label: 'All' }, ...POSES].filter((o) => o.value === 'all' || all.some((p) => p.pose === o.value))

  return (
    <SheetPage title="Compare">
      <div className="chips pg-range">
        {poseOptions.map((o) => (
          <button key={o.value} className={`chip ${pose === o.value ? 'on' : ''}`} onClick={() => changePose(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
      {list.length < 2 || !a || !b ? (
        <Empty title="Need two photos" sub="Add at least two photos of this pose to compare them." />
      ) : (
        <>
          <div className="pg-compare-summary">
            <div>
              <div className="label-xs">Between</div>
              <div className="pg-compare-dates">
                {dateWithYear(a.date)} → {dateWithYear(b.date)}
                <span className="muted"> · {Math.abs(daysBetween(a.date, b.date))} days</span>
              </div>
            </div>
            <div className="pg-compare-change">
              <div className="label-xs">Trend change</div>
              <div className="pg-compare-val">{wa != null && wb != null ? `${signed(kgToDisplay(wb - wa, units))} ${unit}` : '–'}</div>
            </div>
          </div>
          <Segmented
            value={mode}
            options={[
              { value: 'slider', label: 'Slider' },
              { value: 'side', label: 'Side by side' },
            ]}
            onChange={setMode}
          />
          <div className="pg-gap-top">
            {mode === 'slider' ? (
              <BeforeAfter before={a.id} after={b.id} beforeLabel={formatShort(a.date)} afterLabel={formatShort(b.date)} />
            ) : (
              <div className="grid2">
                <CompareSide id={a.id} title={formatShort(a.date)} weight={wa != null ? `${kgToDisplay(wa, units).toFixed(1)} ${unit}` : undefined} />
                <CompareSide id={b.id} title={formatShort(b.date)} weight={wb != null ? `${kgToDisplay(wb, units).toFixed(1)} ${unit}` : undefined} />
              </div>
            )}
          </div>
          <div className="section-label">Before</div>
          <div className="chips pg-strip">
            {list.map((p) => (
              <Thumb key={p.id} photo={p} small selected={p.id === aId} onClick={() => setA(p.id)} />
            ))}
          </div>
          <div className="section-label">After</div>
          <div className="chips pg-strip">
            {list.map((p) => (
              <Thumb key={p.id} photo={p} small selected={p.id === bId} onClick={() => setB(p.id)} />
            ))}
          </div>
          {(wa == null || wb == null) && <div className="muted small pg-gap-top">Weight change needs weigh-ins on or before both photo dates.</div>}
        </>
      )}
    </SheetPage>
  )
}

function CompareSide(props: { id: string; title: string; weight?: string }) {
  const url = usePhotoUrl(props.id)
  return (
    <div>
      <div className="pg-side">{url && <img src={url} alt="" draggable={false} />}</div>
      <div className="pg-side-cap">
        <strong>{props.title}</strong>
        {props.weight && <span className="muted">{props.weight}</span>}
      </div>
    </div>
  )
}

function BeforeAfter(props: { before: string; after: string; beforeLabel: string; afterLabel: string }) {
  const before = usePhotoUrl(props.before)
  const after = usePhotoUrl(props.after)
  const [pos, setPos] = useState(50)
  const box = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)

  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = box.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    setPos(Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)))
  }

  return (
    <>
      <div className="pg-ba-wrap">
        <div
          ref={box}
          className="pg-ba"
          onPointerDown={(e) => {
            dragging.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
            move(e)
          }}
          onPointerMove={(e) => {
            if (dragging.current) move(e)
          }}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
        >
          {after && <img src={after} alt="" draggable={false} />}
          {before && <img src={before} alt="" draggable={false} style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />}
          <div className="pg-ba-line" style={{ left: `${pos}%` }}>
            <div className="pg-ba-knob">
              <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="square" strokeLinejoin="miter">
                <path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />
              </svg>
            </div>
          </div>
          <span className="pg-ba-tag left">{props.beforeLabel}</span>
          <span className="pg-ba-tag right">{props.afterLabel}</span>
        </div>
      </div>
      <input className="slant-range pg-ba-range" type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Before and after position" />
    </>
  )
}
