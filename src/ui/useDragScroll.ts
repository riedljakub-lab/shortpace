import { useEffect, useRef } from 'react'

/**
 * Lets a mouse drag a sideways row, as a finger does. Touch and trackpad already scroll by
 * themselves. Also brings the chosen card into view.
 */
export function useDragScroll() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const chosen = el.querySelector<HTMLElement>('input:checked')?.closest('label')
    if (chosen) el.scrollLeft = chosen.offsetLeft - el.offsetLeft

    let start: { x: number; left: number } | null = null
    let dragged = false
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      start = { x: e.clientX, left: el.scrollLeft }
      dragged = false
    }
    const move = (e: PointerEvent) => {
      if (!start) return
      const by = e.clientX - start.x
      if (Math.abs(by) < 5 && !dragged) return
      dragged = true
      el.style.scrollSnapType = 'none' // snapping would fight the drag
      el.scrollLeft = start.left - by
    }
    const up = () => {
      start = null
      el.style.scrollSnapType = ''
    }
    // Letting go after a drag must not pick the card under the pointer.
    const click = (e: MouseEvent) => {
      if (!dragged) return
      e.preventDefault()
      e.stopPropagation()
      dragged = false
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    el.addEventListener('click', click, true)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      el.removeEventListener('click', click, true)
    }
  }, [])
  return ref
}
