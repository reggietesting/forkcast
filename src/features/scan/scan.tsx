import './scan.css'
import type { Food } from '../../types'
import { openFoodEditor } from './editor'

export { openBarcodeScanner } from './barcode'
export { openLabelScanner } from './label'

export function openCustomFoodEditor(initial: Food | undefined, onSave?: (f: Food) => void): void {
  openFoodEditor(initial, onSave)
}
