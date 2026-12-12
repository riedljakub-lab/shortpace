import { useEffect, useRef, type RefObject } from 'react'

/** Calls `close` after a tap or click outside the box, as long as `open`. */
export function useOutside(box: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  const latest = useRef(close)
  useEffect(() => {
    latest.current = close
  })
  useEffect(() => {
    if (!open) return
    let timer: number | undefined
    // On release, and a moment later: closing moves the page, and the tap must first land on what
    // the finger was on. A scroll ends in pointercancel, so it closes nothing.
    const onUp = (e: Event) => {
      if (box.current?.contains(e.target as Node)) return
      timer = window.setTimeout(() => latest.current(), 80)
    }
    document.addEventListener('pointerup', onUp)
    return () => {
      document.removeEventListener('pointerup', onUp)
      window.clearTimeout(timer)
    }
  }, [box, open])
}
