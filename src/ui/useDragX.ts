import { useRef, type PointerEvent } from 'react'

/** Further than this and letting go counts. */
const ENOUGH = 60
/** Before this it's a tap, or the start of a scroll. */
const SLOP = 10
/** The content moves less than the finger, and never far. */
const FOLLOW = 0.35
const FOLLOW_MAX = 56

export interface DragX {
  /** Missing: nothing on that side, so the content only gives a little. */
  left?: () => void
  right?: () => void
}

/**
 * Drag a box sideways, with a finger or a mouse: one drag, one step. `handlers` go on the box,
 * `content` on what moves inside it. Scrolling up and down stays the browser's (the box needs
 * `touch-pan-y`). Always offer buttons for the same steps: a drag can't be found or typed.
 */
export function useDragX(drag?: DragX) {
  const content = useRef<HTMLDivElement>(null)
  const start = useRef<{ id: number; x: number; y: number; on: boolean } | null>(null)

  const move = (px: number, smooth: boolean) => {
    const style = content.current?.style
    if (!style) return
    style.transition = smooth ? 'transform 200ms ease-out' : 'none'
    style.transform = px ? `translateX(${px}px)` : ''
  }
  const drop = () => {
    if (start.current?.on) move(0, true)
    start.current = null
  }

  const handlers = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      start.current = null
      if (!e.isPrimary || e.button !== 0) return
      if ((e.target as Element).closest('button, a')) return
      start.current = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false }
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const s = start.current
      if (!s || s.id !== e.pointerId) return
      const [dx, dy] = [e.clientX - s.x, e.clientY - s.y]
      if (!s.on) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SLOP) return
        // Clearly sideways, or it isn't ours.
        if (Math.abs(dx) < Math.abs(dy) * 1.5) {
          start.current = null
          return
        }
        s.on = true
        // Keep following a mouse that leaves the box.
        e.currentTarget.setPointerCapture?.(e.pointerId)
      }
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
      const give = (dx < 0 ? drag?.left : drag?.right) ? FOLLOW : FOLLOW / 4
      move(Math.max(-FOLLOW_MAX, Math.min(FOLLOW_MAX, dx * give)), false)
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      const s = start.current
      if (!s || s.id !== e.pointerId) return
      const dx = e.clientX - s.x
      const step = s.on && Math.abs(dx) >= ENOUGH ? (dx < 0 ? drag?.left : drag?.right) : undefined
      drop()
      step?.()
    },
    onPointerCancel: drop,
  }
  return { content, handlers: drag ? handlers : undefined }
}
