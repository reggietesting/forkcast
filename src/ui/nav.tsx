import { useSyncExternalStore, type ReactNode } from 'react'

type SheetEntry = { id: number; node: ReactNode; closing: boolean; overlay: boolean }

let stack: SheetEntry[] = []
let nextId = 1
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((l) => l())
}

export function openSheet(node: ReactNode, overlay = false): number {
  const id = nextId++
  stack = [...stack, { id, node, closing: false, overlay }]
  emit()
  return id
}

export function closeSheet(id?: number) {
  const target = id ?? stack.filter((s) => !s.closing).at(-1)?.id
  if (target == null) return
  stack = stack.map((s) => (s.id === target ? { ...s, closing: true } : s))
  emit()
  window.setTimeout(() => {
    stack = stack.filter((s) => s.id !== target)
    emit()
  }, 220)
}

export function closeAllSheets() {
  stack.forEach((s) => closeSheet(s.id))
}

export function useSheets(): SheetEntry[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => stack,
  )
}

let toastText = ''
let toastTimer: number | undefined
const toastListeners = new Set<() => void>()

export function toast(text: string) {
  toastText = text
  toastListeners.forEach((l) => l())
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toastText = ''
    toastListeners.forEach((l) => l())
  }, 2200)
}

export function useToast(): string {
  return useSyncExternalStore(
    (l) => {
      toastListeners.add(l)
      return () => toastListeners.delete(l)
    },
    () => toastText,
  )
}
