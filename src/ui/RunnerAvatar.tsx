import { useMemo } from 'react'
import { runnerOf, type RunnerId } from '../config/runners'
import { pixelRunner } from './pixelRunner'

interface Props {
  runner: RunnerId
  /** 1–10: the shorts lose one pixel row per level. */
  level: number
  /** full = whole body in its scene (2:3); square = head and shoulders. */
  crop?: 'full' | 'square'
  /** Width in px. Use multiples of 32 (full) or 24 (square) so pixels stay sharp. */
  size?: number
  /** Read aloud instead of "Marathoner, level 4". */
  label?: string
  decorative?: boolean
  className?: string
}

/** Your runner, drawn in pixels. Sizes are whole pixels, so it never looks blurry. */
export function RunnerAvatar({
  runner,
  level,
  crop = 'full',
  size,
  label,
  decorative = false,
  className = '',
}: Props) {
  const r = runnerOf(runner)
  const lvl = Math.max(1, Math.min(10, Math.round(level || 1)))
  const square = crop === 'square'
  const width = size ?? (square ? 48 : 96)
  const rects = useMemo(() => pixelRunner(r.look, lvl), [r, lvl])
  return (
    <svg
      viewBox={square ? '4 0 24 24' : '0 0 32 48'}
      width={width}
      height={square ? width : width * 1.5}
      shapeRendering="crispEdges"
      className={`shrink-0 ${square ? 'rounded-md' : 'rounded-lg'} ${className}`}
      {...(decorative
        ? { 'aria-hidden': true, focusable: false }
        : { role: 'img', 'aria-label': label ?? `${r.name}, level ${lvl}` })}
    >
      {rects.map((p) => (
        <rect
          key={`${p.x},${p.y},${p.fill}`}
          x={p.x}
          y={p.y}
          width={p.w}
          height={1}
          fill={p.fill}
        />
      ))}
    </svg>
  )
}
