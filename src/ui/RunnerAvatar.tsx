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

const pictures = new Map<string, string>()

/**
 * One runner as one picture, drawn once and then reused. As ~400 separate squares on the page, a
 * squad of 50 was 40,000 elements and took seconds to show.
 */
function pictureOf(
  runner: RunnerId,
  variant: ReturnType<typeof variantSex>,
  level: number,
  crop: keyof typeof VIEWBOX,
): string {
  const key = `${runner}|${variant}|${level}|${crop}`
  const drawn = pictures.get(key)
  if (drawn) return drawn
  const body = pixelRunner(runnerLook(runner, variant).look, level)
  // Squares of one colour become one shape. They never overlap, so their order doesn't matter.
  const shapes = new Map<string, string>()
  for (const p of crop === 'full' ? body : [...sceneMargin(body, crop), ...body]) {
    shapes.set(p.fill, `${shapes.get(p.fill) ?? ''}M${p.x} ${p.y}h${p.w}v1h-${p.w}z`)
  }
  const paths = [...shapes].map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEWBOX[crop]}" shape-rendering="crispEdges">${paths}</svg>`
  const src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  pictures.set(key, src)
  return src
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
  return (
    <img
      src={pictureOf(runner, v, lvl, crop)}
      alt={decorative ? '' : (label ?? `${r.name}, level ${lvl}`)}
      width={width}
      height={square ? width : width * 1.5}
      draggable={false}
      className={`max-w-none shrink-0 ${square ? 'rounded-md' : 'rounded-lg'} ${className}`}
    />
  )
}
