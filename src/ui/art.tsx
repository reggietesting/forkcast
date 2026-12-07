import { useEffect, useRef, useState } from 'react'
import { del, get, set } from 'idb-keyval'
import { setState, useStore } from '../store'
import { toast } from './nav'
import { Row } from './kit'

export type ArtSlot = 'bg' | 'portrait'

export function useArtUrl(slot: ArtSlot): string | null {
  const version = useStore((s) => s.settings.art[slot])
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    let made: string | null = null
    if (!version) {
      setUrl(null)
      return
    }
    get<Blob>(`art:${slot}`).then((b) => {
      if (!live || !b) return
      made = URL.createObjectURL(b)
      setUrl(made)
    })
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [slot, version])
  return url
}

async function shrink(file: File, max: number, keepAlpha: boolean): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale)
  canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), keepAlpha ? 'image/png' : 'image/jpeg', 0.86),
  )
}

export function ArtPicker() {
  const art = useStore((s) => s.settings.art)
  const bgInput = useRef<HTMLInputElement>(null)
  const portraitInput = useRef<HTMLInputElement>(null)
  const bgUrl = useArtUrl('bg')
  const portraitUrl = useArtUrl('portrait')

  const pick = async (slot: ArtSlot, file?: File) => {
    if (!file) return
    try {
      const blob = await shrink(file, slot === 'bg' ? 1600 : 1200, slot === 'portrait')
      await set(`art:${slot}`, blob)
      setState((s) => void (s.settings.art[slot] = Date.now()))
      toast(slot === 'bg' ? 'Background set' : 'Portrait set')
    } catch {
      toast('Couldn’t read that image')
    }
  }

  const clear = async (slot: ArtSlot) => {
    await del(`art:${slot}`)
    setState((s) => void delete s.settings.art[slot])
  }

  return (
    <div>
      <input ref={bgInput} type="file" accept="image/*" hidden onChange={(e) => pick('bg', e.target.files?.[0] ?? undefined)} />
      <input ref={portraitInput} type="file" accept="image/*" hidden onChange={(e) => pick('portrait', e.target.files?.[0] ?? undefined)} />
      <Row
        title="Background"
        sub={art.bg ? 'Your image' : 'Moonlit sea (default)'}
        right={
          <div className="art-actions">
            {bgUrl && <span className="art-thumb" style={{ backgroundImage: `url(${bgUrl})` }} />}
            <button className="link" onClick={() => bgInput.current?.click()}>
              {art.bg ? 'Change' : 'Choose'}
            </button>
            {art.bg && (
              <button className="link" style={{ color: 'var(--bad)' }} onClick={() => clear('bg')}>
                Reset
              </button>
            )}
          </div>
        }
      />
      <Row
        title="Character portrait"
        sub={art.portrait ? 'Slides in behind your screens' : 'A transparent PNG looks best'}
        right={
          <div className="art-actions">
            {portraitUrl && <span className="art-thumb contain" style={{ backgroundImage: `url(${portraitUrl})` }} />}
            <button className="link" onClick={() => portraitInput.current?.click()}>
              {art.portrait ? 'Change' : 'Choose'}
            </button>
            {art.portrait && (
              <button className="link" style={{ color: 'var(--bad)' }} onClick={() => clear('portrait')}>
                Remove
              </button>
            )}
          </div>
        }
      />
      {art.portrait && (
        <label className="field" style={{ marginTop: 10 }}>
          <span className="field-label">Portrait strength · {Math.round(art.portraitOpacity * 100)}%</span>
          <input
            type="range"
            className="slant-range"
            min={10}
            max={100}
            step={5}
            value={Math.round(art.portraitOpacity * 100)}
            onChange={(e) => setState((s) => void (s.settings.art.portraitOpacity = Number(e.target.value) / 100))}
          />
        </label>
      )}
      <label className="field" style={{ marginTop: 10 }}>
        <span className="field-label">Background dimming · {Math.round(art.bgDim * 100)}%</span>
        <input
          type="range"
          className="slant-range"
          min={0}
          max={90}
          step={5}
          value={Math.round(art.bgDim * 100)}
          onChange={(e) => setState((s) => void (s.settings.art.bgDim = Number(e.target.value) / 100))}
        />
      </label>
      <div className="muted small">Your images stay on this phone and are never uploaded.</div>
    </div>
  )
}
