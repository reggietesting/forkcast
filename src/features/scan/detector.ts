import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill'

prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? new URL('scan/zxing_reader.wasm', document.baseURI).href : prefix + path),
  },
})

let detector: BarcodeDetector | null = null

export function getDetector(): BarcodeDetector {
  detector ??= new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })
  return detector
}
