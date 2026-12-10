import { useMemo } from 'react'
import { runnerLook, variantSex, type RunnerId } from '../config/runners'
import { pixelRunner, type PixelRect } from './pixelRunner'

/** The head (x 9–22, y 1–14) with air around it: 3 rows of sky are added above the 32×48 grid. */
export const SQUARE_VIEWBOX = '5 -3 22 22'
/** The whole runner in a square: 52×52, so the 44-row body fills about 85% of it. */
export const TILE_VIEWBOX = '-10 -4 52 52'
const VIEWBOX = { full: '0 0 32 48', square: SQUARE_VIEWBOX, tile: TILE_VIEWBOX }

/** Stretches the scene past the 32×48 grid: each row's edge colour goes sideways, a sky colour goes up. */
function sceneMargin(rects: readonly PixelRect[], crop: 'square' | 'tile'): PixelRect[] {
  const at = (x: number, y: number) =>
    rects.find((p) => p.y === y && p.x <= x && p.x + p.w > x)?.fill ?? '#ffffff'
  // Row 6 is below every scene's top decoration (bunting, lamps), so it reads as sky.
  if (crop === 'square') return [5, 4, 3].map((d) => ({ x: 5, y: -d + 2, w: 22, fill: at(5, 6) }))
  const out: PixelRect[] = []
  for (let y = -4; y < 48; y++) {
    if (y < 0) out.push({ x: -10, y, w: 52, fill: at(0, 6) })
    else out.push({ x: -10, y, w: 10, fill: at(0, y) }, { x: 32, y, w: 10, fill: at(31, y) })
  }
  return out
}

interface Props {
  runner: RunnerId
  /** 1–10: the shorts lose one pixel row per level. */
  level: number
  /** Picks the women's or men's variant. Anything but 'women' draws the men's. */
  sex?: string | null
  /** full = whole body in its scene (2:3); tile = whole body in a square, for pickers;
   *  square = the head with air around it (1:1), for round avatars. */
  crop?: 'full' | 'square' | 'tile'
  /** Width in px. Multiples of 32 (full), 52 (tile: 104, 156) or 22 (square: 44, 66, 88) stay sharp. */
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
  sex,
  crop = 'full',
  size,
  label,
  decorative = false,
  className = '',
}: Props) {
  const v = variantSex(sex)
  const r = runnerLook(runner, v)
  const lvl = Math.max(1, Math.min(10, Math.round(level || 1)))
  const square = crop !== 'full'
  const width = size ?? (crop === 'square' ? 44 : crop === 'tile' ? 104 : 96)
  const rects = useMemo(() => {
    const body = pixelRunner(runnerLook(runner, v).look, lvl)
    return crop === 'full' ? body : [...sceneMargin(body, crop), ...body]
  }, [runner, v, lvl, crop])
  return (
    <svg
      viewBox={VIEWBOX[crop]}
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
