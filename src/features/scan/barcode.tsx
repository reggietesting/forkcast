import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import type { BarcodeDetector } from 'barcode-detector/ponyfill'
import type { Food } from '../../types'
import { SheetPage, Card } from '../../ui/kit'
import { openSheet, closeSheet } from '../../ui/nav'
import { IconBolt, IconLabel } from '../../ui/icons'
import { getState } from '../../store'
import { lookupBarcode } from '../../food/remote'
import { newCustomFood } from '../../food/library'
import { openLabelScanner } from './label'
import { openFoodEditor } from './editor'

export function openBarcodeScanner(onFood: (f: Food) => void) {
  openSheet(<BarcodeScanner onFood={onFood} />)
}

let detectorPromise: Promise<BarcodeDetector> | null = null

function loadDetector(): Promise<BarcodeDetector> {
  detectorPromise ??= import('./detector')
    .then((m) => m.getDetector())
    .catch((e) => {
      detectorPromise = null
      throw e
    })
  return detectorPromise
}

function stripCode(c: string) {
  return c.replace(/\D/g, '').replace(/^0+/, '')
}

function pickCode(list: { rawValue: string }[]): string | undefined {
  return list.map((b) => b.rawValue.replace(/\D/g, '')).find((v) => v.length >= 8 && v.length <= 14)
}

type Cam = 'starting' | 'live' | 'denied' | 'unavailable' | 'paused'
type Phase = 'scanning' | 'looking' | 'notfound' | 'offline'

const IconCamera = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
    <circle cx="12" cy="13" r="3.5" />
  </svg>
)

function BarcodeScanner(props: { onFood: (f: Food) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const timerRef = useRef<number | undefined>(undefined)
  const genRef = useRef(0)
  const scanningRef = useRef(false)
  const aliveRef = useRef(true)
  const phaseRef = useRef<Phase>('scanning')
  const camRef = useRef<Cam>('starting')
  const [cam, setCamState] = useState<Cam>('starting')
  const [phase, setPhaseState] = useState<Phase>('scanning')
  const [code, setCode] = useState('')
  const [torchSupported, setTorchSupported] = useState(false)
  const [torchOn, setTorchOn] = useState(false)
  const [typed, setTyped] = useState('')
  const [typedError, setTypedError] = useState('')
  const [photoMsg, setPhotoMsg] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [readerError, setReaderError] = useState(false)

  const setCam = (c: Cam) => {
    camRef.current = c
    setCamState(c)
  }
  const setPhase = (p: Phase) => {
    phaseRef.current = p
    setPhaseState(p)
  }

  const stopCamera = () => {
    genRef.current++
    scanningRef.current = false
    window.clearTimeout(timerRef.current)
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    const v = videoRef.current
    if (v) v.srcObject = null
    setTorchOn(false)
    setTorchSupported(false)
  }

  const tick = async (gen: number) => {
    if (gen !== genRef.current || !scanningRef.current) return
    const v = videoRef.current
    if (v && v.readyState >= 2 && v.videoWidth > 0) {
      let det: BarcodeDetector
      try {
        det = await loadDetector()
      } catch {
        if (gen === genRef.current) setReaderError(true)
        return
      }
      if (gen !== genRef.current || !scanningRef.current) return
      try {
        const hit = pickCode(await det.detect(v))
        if (hit && gen === genRef.current && scanningRef.current) {
          void handleCode(hit)
          return
        }
      } catch {
        if (gen !== genRef.current) return
      }
    }
    if (gen === genRef.current && scanningRef.current) timerRef.current = window.setTimeout(() => void tick(gen), 200)
  }

  const startCamera = async () => {
    stopCamera()
    const gen = genRef.current
    setCam('starting')
    setReaderError(false)
    if (!navigator.mediaDevices?.getUserMedia) {
      setCam('unavailable')
      return
    }
    void loadDetector().catch(() => setReaderError(true))
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
    } catch (e) {
      if (gen !== genRef.current || !aliveRef.current) return
      const name = e instanceof DOMException ? e.name : ''
      setCam(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'unavailable')
      return
    }
    if (gen !== genRef.current || !aliveRef.current) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    streamRef.current = stream
    const track = stream.getVideoTracks()[0]
    track?.addEventListener('ended', () => {
      if (streamRef.current !== stream) return
      stopCamera()
      setCam('paused')
    })
    const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined
    setTorchSupported(!!caps?.torch)
    const v = videoRef.current
    if (v) {
      v.srcObject = stream
      await v.play().catch(() => {})
    }
    if (gen !== genRef.current) return
    setCam('live')
    scanningRef.current = true
    void tick(gen)
  }

  const finish = (f: Food) => {
    aliveRef.current = false
    stopCamera()
    closeSheet()
    props.onFood(f)
  }

  const handleCode = async (raw: string) => {
    const digits = raw.replace(/\D/g, '')
    stopCamera()
    if ('vibrate' in navigator) navigator.vibrate(60)
    setCode(digits)
    setPhase('looking')
    const target = stripCode(digits)
    const mine = getState().customFoods.find((f) => f.barcode && stripCode(f.barcode) === target)
    if (mine) {
      finish(mine)
      return
    }
    if (!navigator.onLine) {
      setPhase('offline')
      return
    }
    try {
      const food = await Promise.race([
        lookupBarcode(digits),
        new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error('timeout')), 15000)),
      ])
      if (!aliveRef.current) return
      if (food) finish(food)
      else setPhase('notfound')
    } catch {
      if (aliveRef.current) setPhase('offline')
    }
  }

  useEffect(() => {
    aliveRef.current = true
    void startCamera()
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        if (streamRef.current) {
          stopCamera()
          setCam('paused')
        }
      } else if (camRef.current === 'paused' && phaseRef.current === 'scanning' && aliveRef.current) {
        void startCamera()
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      aliveRef.current = false
      stopCamera()
    }
  }, [])

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track) return
    const on = !torchOn
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as unknown as MediaTrackConstraintSet] })
      setTorchOn(on)
    } catch {
      setTorchSupported(false)
    }
  }

  const scanAgain = () => {
    setCode('')
    setPhotoMsg('')
    setPhase('scanning')
    void startCamera()
  }

  const submitTyped = (e: FormEvent) => {
    e.preventDefault()
    const digits = typed.replace(/\D/g, '')
    if (digits.length < 8 || digits.length > 14) {
      setTypedError('Barcodes have 8 to 14 digits. Check the number under the bars.')
      return
    }
    setTypedError('')
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    void handleCode(digits)
  }

  const onPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPhotoMsg('')
    setPhotoBusy(true)
    if (streamRef.current) {
      stopCamera()
      setCam('paused')
    }
    try {
      const det = await loadDetector()
      const bitmap = await createImageBitmap(file)
      let hit: string | undefined
      try {
        hit = pickCode(await det.detect(bitmap))
      } finally {
        bitmap.close()
      }
      if (!aliveRef.current) return
      if (hit) void handleCode(hit)
      else setPhotoMsg('No barcode found in that photo. Get closer so the bars fill more of the picture, and keep it sharp.')
    } catch {
      if (aliveRef.current) setPhotoMsg('Couldn’t read that photo. Try another one, or type the number.')
    } finally {
      if (aliveRef.current) setPhotoBusy(false)
    }
  }

  const onLabel = () =>
    openLabelScanner((f) => {
      finish(f)
    }, code)

  const onManual = () =>
    openFoodEditor({ ...newCustomFood(), barcode: code }, (f) => {
      finish(f)
    })

  const scanning = phase === 'scanning'

  return (
    <SheetPage
      title="Scan barcode"
      onClose={() => {
        aliveRef.current = false
        stopCamera()
      }}
    >
      <input ref={fileRef} type="file" accept="image/*" className="scan-file" onChange={onPhoto} />

      <div className={`scan-stage ${scanning || phase === 'looking' ? '' : 'hidden'} ${scanning && (cam === 'denied' || cam === 'unavailable' || cam === 'paused') ? 'compact' : ''}`}>
        <div className="scan-view">
          <video ref={videoRef} playsInline muted autoPlay className={cam === 'live' ? 'on' : ''} />
          {cam === 'live' && scanning && (
            <>
              <div className="scan-frame">
                <i className="scan-corner tl" />
                <i className="scan-corner tr" />
                <i className="scan-corner bl" />
                <i className="scan-corner br" />
                <div className="scan-line" />
              </div>
              <div className={`scan-hint ${readerError ? 'bad' : ''}`}>{readerError ? 'The barcode reader didn’t load. Type the number below.' : 'Line up the barcode inside the box'}</div>
              {torchSupported && (
                <button className={`icon-btn scan-torch ${torchOn ? 'on' : ''}`} onClick={toggleTorch} aria-label={torchOn ? 'Turn light off' : 'Turn light on'}>
                  <IconBolt />
                </button>
              )}
            </>
          )}
          {cam === 'starting' && scanning && (
            <div className="scan-msg">
              <div className="scan-spinner" />
              <div className="scan-msg-status">Starting the camera…</div>
            </div>
          )}
          {cam === 'denied' && scanning && (
            <div className="scan-msg">
              <span className="scan-badge">
                <IconCamera />
              </span>
              <div className="scan-msg-title">Camera access is off</div>
              <div className="small">Allow camera access for Safari (Settings → Apps → Safari → Camera), then try again. You can also type the number or use a photo below.</div>
              <button className="btn" onClick={() => void startCamera()}>
                Try again
              </button>
            </div>
          )}
          {cam === 'unavailable' && scanning && (
            <div className="scan-msg">
              <span className="scan-badge">
                <IconCamera />
              </span>
              <div className="scan-msg-title">No camera available</div>
              <div className="small">Type the number or use a photo of the barcode below.</div>
              <button className="btn" onClick={() => void startCamera()}>
                Try again
              </button>
            </div>
          )}
          {cam === 'paused' && scanning && (
            <div className="scan-msg">
              <span className="scan-badge">
                <IconCamera />
              </span>
              <div className="scan-msg-title">Camera paused</div>
              <button className="btn primary" onClick={() => void startCamera()}>
                Restart camera
              </button>
            </div>
          )}
          {phase === 'looking' && (
            <div className="scan-msg">
              <div className="scan-spinner" />
              <div className="scan-msg-title">Looking up {code}…</div>
            </div>
          )}
        </div>
      </div>

      {(phase === 'notfound' || phase === 'offline') && (
        <Card className="hero">
          <div className="scan-result-code num">{code}</div>
          {phase === 'notfound' ? (
            <>
              <div className="scan-msg-title">We couldn’t find this product</div>
              <div className="muted small scan-tip">Add it once with its barcode and it will scan instantly next time.</div>
            </>
          ) : (
            <>
              <div className="scan-msg-title">You seem to be offline</div>
              <div className="muted small scan-tip">The food databases couldn’t be reached. You can add it yourself now, or try again when you have a connection.</div>
            </>
          )}
          <div className="scan-choices">
            <button className="btn primary block" onClick={onLabel}>
              <IconLabel /> Scan the nutrition label
            </button>
            <button className="btn block" onClick={onManual}>
              Enter it manually
            </button>
            {phase === 'offline' && (
              <button className="btn block" onClick={() => void handleCode(code)}>
                Try the lookup again
              </button>
            )}
            <button className="btn block" onClick={scanAgain}>
              Scan again
            </button>
          </div>
        </Card>
      )}

      {scanning && (
        <Card>
          <form className="scan-type" onSubmit={submitTyped}>
            <label className="field scan-digits">
              <span className="field-label">Type the number</span>
              <span className="field-input">
                <input
                  inputMode="numeric"
                  autoComplete="off"
                  enterKeyHint="search"
                  placeholder="e.g. 0123456789012"
                  value={typed}
                  onChange={(e) => {
                    setTyped(e.target.value.replace(/\D/g, '').slice(0, 14))
                    setTypedError('')
                  }}
                />
              </span>
            </label>
            <button className="btn" type="submit" disabled={typed.length < 8}>
              Look up
            </button>
          </form>
          {typedError && <div className="small scan-error">{typedError}</div>}
          <button className="btn block scan-photo-btn" onClick={() => fileRef.current?.click()} disabled={photoBusy}>
            <IconCamera /> {photoBusy ? 'Reading photo…' : 'Use a photo'}
          </button>
          {photoMsg && <div className="small scan-error">{photoMsg}</div>}
        </Card>
      )}
    </SheetPage>
  )
}
