import { useCallback, useState } from 'react'

/** How many `size`d things fit in `room` with `gap` between them; at least one. */
export const howMany = (room: number, size: number, gap: number) =>
  Math.max(1, Math.floor((room + gap) / (size + gap)))

/**
 * Measures a box and says how many rows and columns of a given item fit in it. Put `ref` on an
 * element whose size doesn't depend on the items. Infinity while there is nothing to measure
 * (hidden, or no layout as in tests), so nothing is ever left out by mistake.
 */
export function useFit(item: { width?: number; height: number; gap: number }) {
  const [box, setBox] = useState({ width: 0, height: 0 })
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return
    const measure = () => setBox({ width: el.clientWidth, height: el.clientHeight })
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  if (!box.height) return { ref, columns: Infinity, rows: Infinity }
  return {
    ref,
    columns: item.width ? howMany(box.width, item.width, item.gap) : 1,
    rows: howMany(box.height, item.height, item.gap),
  }
}
