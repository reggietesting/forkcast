import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import type { Food, NutrientKey, Nutrients } from '../../types'
import { SheetPage, Card, Progress, Row } from '../../ui/kit'
import { openSheet, closeSheet } from '../../ui/nav'
import { IconLabel } from '../../ui/icons'
import { NUTRIENTS, NUTRIENT_BY_KEY, fmtNutrient } from '../../nutrients'
import { newCustomFood } from '../../food/library'
import { parseLabel, type ParsedLabel } from './parseLabel'
import { openFoodEditor } from './editor'

export function openLabelScanner(onFood: (f: Food) => void, barcode?: string) {
  openSheet(<LabelScanner onFood={onFood} barcode={barcode} />)
}

export function foodFromLabel(p: ParsedLabel, barcode?: string): Food {
  const base = newCustomFood()
  const values: Nutrients = { ...p.values }
  let per100: Nutrients = values
  let label = p.servingLabel ?? '1 serving'
  let grams = 100
  let gramsKnown = true
  if (p.per === '100g') {
    if (p.servingGrams) grams = p.servingGrams
    else label = '100 g'
  } else if (p.servingGrams) {
    grams = p.servingGrams
    per100 = {}
    for (const k in values) {
      const key = k as NutrientKey
      per100[key] = (values[key]! * 100) / grams
    }
  } else {
    gramsKnown = false
  }
  return { ...base, barcode: barcode || undefined, per100, servings: [{ label, grams }], gramsKnown }
}

type Phase = 'idle' | 'reading' | 'done' | 'failed' | 'error'

function luminance(px: Uint8ClampedArray, i: number) {
  return (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0
}

async function prepareImage(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const w = img.naturalWidth
    const h = img.naturalHeight
    const scale = 1800 / Math.max(w, h)
    const cw = Math.max(1, Math.round(w * scale))
    const ch = Math.max(1, Math.round(h * scale))
    const canvas = document.createElement('canvas')
    canvas.width = cw
    canvas.height = ch
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('No canvas')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, cw, ch)
    const data = ctx.getImageData(0, 0, cw, ch)
    const px = data.data
    const hist = new Uint32Array(256)
    for (let i = 0; i < px.length; i += 4) hist[luminance(px, i)]++
    const total = cw * ch
    let lo = 0
    let hi = 255
    for (let acc = 0, v = 0; v < 256; v++) {
      acc += hist[v]
      if (acc >= total * 0.01) {
        lo = v
        break
      }
    }
    for (let acc = 0, v = 255; v >= 0; v--) {
      acc += hist[v]
      if (acc >= total * 0.01) {
        hi = v
        break
      }
    }
    const range = Math.max(16, hi - lo)
    const lut = new Uint8ClampedArray(256)
    for (let v = 0; v < 256; v++) {
      const x = Math.min(1, Math.max(0, (v - lo) / range))
      lut[v] = Math.round(Math.min(1, Math.max(0, (x - 0.5) * 1.35 + 0.5)) * 255)
    }
    for (let i = 0; i < px.length; i += 4) {
      const y = lut[luminance(px, i)]
      px[i] = y
      px[i + 1] = y
      px[i + 2] = y
    }
    ctx.putImageData(data, 0, 0)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

function score(p: ParsedLabel) {
  return p.found.length + (p.values.kcal != null ? 2 : 0)
}

function LabelScanner(props: { onFood: (f: Food) => void; barcode?: string }) {
  const cameraRef = useRef<HTMLInputElement>(null)
  const libraryRef = useRef<HTMLInputElement>(null)
  const workerRef = useRef<{ terminate: () => Promise<unknown> } | null>(null)
  const runRef = useRef(0)
  const [phase, setPhase] = useState<Phase>('idle')
  const [preview, setPreview] = useState('')
  const [progress, setProgress] = useState(0)
  const [status, setStatus] = useState('')
  const [parsed, setParsed] = useState<ParsedLabel | null>(null)
  const [rawText, setRawText] = useState('')
  const [showText, setShowText] = useState(false)

  useEffect(() => {
    return () => {
      runRef.current++
      workerRef.current?.terminate().catch(() => {})
      workerRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!preview) return
    return () => URL.revokeObjectURL(preview)
  }, [preview])

  const finish = (f: Food) => {
    closeSheet()
    props.onFood(f)
  }

  const openEditor = (p: ParsedLabel) => {
    const missing = (['kcal', 'protein', 'carbs', 'fat'] as NutrientKey[]).filter((k) => p.values[k] == null).map((k) => NUTRIENT_BY_KEY[k].label.toLowerCase())
    const basis = p.per === '100g' ? (p.servingGrams ? ` Values were read per 100 g and shown here for a ${p.servingGrams} g serving.` : ' Values were read per 100 g.') : ''
    const weight = p.per === 'serving' && !p.servingGrams ? ' The serving weight wasn’t found; add it if you know it.' : ''
    openFoodEditor(foodFromLabel(p, props.barcode), finish, {
      notice: `Check the numbers. Label reading can make mistakes.${basis}${weight}`,
      missing,
    })
  }

  const run = async (file: File) => {
    const id = ++runRef.current
    const alive = () => runRef.current === id
    workerRef.current?.terminate().catch(() => {})
    workerRef.current = null
    setPreview(URL.createObjectURL(file))
    setParsed(null)
    setRawText('')
    setShowText(false)
    setPhase('reading')
    setProgress(0.02)
    setStatus('Preparing the photo…')
    let pass = 0
    try {
      const canvas = await prepareImage(file)
      if (!alive()) return
      setStatus('Getting the label reader ready…')
      const T = await import('tesseract.js')
      if (!alive()) return
      const worker = await T.createWorker('eng', 1, {
        workerPath: new URL('ocr/worker.min.js', document.baseURI).href,
        corePath: new URL('ocr/core', document.baseURI).href,
        langPath: new URL('ocr/lang', document.baseURI).href,
        gzip: true,
        logger: (m) => {
          if (!alive()) return
          if (m.status === 'recognizing text') {
            setStatus(pass === 0 ? 'Reading the label…' : 'Trying another way of reading it…')
            setProgress(pass === 0 ? 0.15 + m.progress * 0.85 : 0.5 + m.progress * 0.5)
          } else if (pass === 0) {
            setProgress((p) => Math.max(p, Math.min(0.15, 0.03 + m.progress * 0.12)))
          }
        },
      })
      workerRef.current = worker
      if (!alive()) {
        await worker.terminate()
        return
      }
      const texts: string[] = []
      let best: ParsedLabel | null = null
      try {
        await worker.setParameters({ tessedit_pageseg_mode: T.PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' })
        const first = await worker.recognize(canvas)
        if (!alive()) return
        texts.push(first.data.text)
        best = parseLabel(first.data.text)
        if (best.found.length < 5 || best.values.kcal == null) {
          pass = 1
          setProgress(0.5)
          await worker.setParameters({ tessedit_pageseg_mode: T.PSM.AUTO })
          const second = await worker.recognize(canvas)
          if (!alive()) return
          texts.push(second.data.text)
          const alt = parseLabel(second.data.text)
          if (score(alt) > score(best)) best = alt
        }
      } finally {
        if (workerRef.current === worker) workerRef.current = null
        await worker.terminate().catch(() => {})
      }
      if (!alive() || !best) return
      setRawText(texts.join('\n\n— second pass —\n\n'))
      setProgress(1)
      const useful = Object.keys(best.values).length
      if (useful === 0) {
        setPhase('failed')
        return
      }
      setParsed(best)
      setPhase('done')
      openEditor(best)
    } catch {
      if (alive()) setPhase('error')
    }
  }

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) void run(file)
  }

  const manual = () => {
    const base = newCustomFood()
    openFoodEditor({ ...base, barcode: props.barcode || undefined }, finish)
  }

  const pickers = (
    <div className="btn-row">
      <button className="btn primary" onClick={() => cameraRef.current?.click()} disabled={phase === 'reading'}>
        Take photo
      </button>
      <button className="btn" onClick={() => libraryRef.current?.click()} disabled={phase === 'reading'}>
        Choose photo
      </button>
    </div>
  )

  const shown = parsed ? NUTRIENTS.filter((x) => parsed.values[x.key] != null) : []

  return (
    <SheetPage title="Scan label">
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="scan-file" onChange={onPick} />
      <input ref={libraryRef} type="file" accept="image/*" className="scan-file" onChange={onPick} />

      {phase === 'idle' && (
        <Card className="hero">
          <div className="scan-intro">
            <span className="scan-badge">
              <IconLabel />
            </span>
            <div>
              <div className="scan-intro-title">Photograph the Nutrition Facts</div>
              <div className="muted small">Straight on, in good light, with the whole panel filling the frame. Avoid glare on shiny wrappers.</div>
            </div>
          </div>
          {props.barcode && (
            <div className="muted small scan-barcode-note">
              This food will be saved with barcode <span className="num">{props.barcode}</span>, so it scans instantly next time.
            </div>
          )}
          {pickers}
        </Card>
      )}

      {preview && (
        <div className={`scan-preview ${phase === 'reading' ? 'reading' : ''}`}>
          <img src={preview} alt="Label photo" />
          {phase === 'reading' && <div className="scan-line" />}
        </div>
      )}

      {phase === 'reading' && (
        <Card>
          <div className="scan-reading">
            <span className="scan-reading-status">{status}</span>
            <span className="scan-pct num">
              {Math.round(progress * 100)}
              <small>%</small>
            </span>
          </div>
          <div className="scan-bar">
            <Progress value={progress} max={1} />
          </div>
          <div className="muted small scan-reading-sub">This runs on your phone. The first time can take a little longer.</div>
        </Card>
      )}

      {phase === 'done' && parsed && (
        <Card className="hero scan-readout" title="What we read" right={<span className="pill accent">{parsed.per === '100g' ? 'per 100 g' : 'per serving'}</span>}>
          {(parsed.servingLabel || parsed.servingGrams) && (
            <Row
              title="Serving"
              right={[parsed.servingLabel, parsed.servingGrams ? `${parsed.servingGrams} g` : ''].filter(Boolean).join(' · ')}
            />
          )}
          {shown.map((x, i) => (
            <Row
              key={x.key}
              title={
                <>
                  <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                  {x.label}
                </>
              }
              right={fmtNutrient(x.key, parsed.values[x.key])}
            />
          ))}
          <div className="btn-row scan-actions">
            <button className="btn primary" onClick={() => openEditor(parsed)}>
              Review and save
            </button>
          </div>
        </Card>
      )}

      {phase === 'failed' && (
        <Card className="scan-fail">
          <div className="scan-intro-title">No nutrition numbers found</div>
          <div className="muted small scan-tip">Try again closer and straight on, so the Nutrition Facts panel fills the photo and the text is sharp. Flat, even light helps a lot.</div>
          <button className="btn block" onClick={manual}>
            Enter it manually
          </button>
        </Card>
      )}

      {phase === 'error' && (
        <Card className="scan-fail">
          <div className="scan-intro-title">The label reader couldn’t start</div>
          <div className="muted small scan-tip">It needs an internet connection the first time it’s used, to download its reading files. After that it works offline.</div>
          <button className="btn block" onClick={manual}>
            Enter it manually
          </button>
        </Card>
      )}

      {phase !== 'idle' && phase !== 'reading' && <div className="scan-again">{pickers}</div>}

      {rawText && phase !== 'reading' && (
        <div className="scan-raw">
          <button className="link" onClick={() => setShowText(!showText)}>
            {showText ? 'Hide the text that was read' : 'Show the text that was read'}
          </button>
          {showText && <pre>{rawText}</pre>}
        </div>
      )}
    </SheetPage>
  )
}
