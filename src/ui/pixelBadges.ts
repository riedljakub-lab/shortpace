// 16×16 pixel icons for the badges, in the style of the pixel runners: black outline, flat colours.
// Hand-drawn ones are strings, one character per pixel; round ones are drawn from a shape and
// get their outline added. Colours are illustration colours, not theme tokens.
import type { BadgeId } from '../config/badges'
import type { PixelRect } from './pixelRunner'

export const BADGE_PIXELS = 16

const PALETTE = {
  K: '#1d2620', // outline
  W: '#ffffff',
  R: '#e0482b', // vermilion
  G: '#f2b630', // gold
  g: '#c98a12', // gold shade
  O: '#f08a24', // flame
  Y: '#ffd84a', // flame core, moon
  B: '#3d7fd9', // blue flame
  C: '#a8e1ff', // blue flame core
  N: '#45a866', // green
  n: '#2b7a45', // green shade
  S: '#6f7d91', // rock
  T: '#8a5a3b', // wood
} as const
type Colour = keyof typeof PALETTE
const LOCKED_LINE = '#a3aaa4'
const LOCKED_FILL = '#eceee9'

const blank = () => Array.from({ length: BADGE_PIXELS }, () => '.'.repeat(BADGE_PIXELS))
const set = (g: string[], x: number, y: number, c: string) => {
  const row = g[y]
  if (row === undefined || x < 0 || x >= BADGE_PIXELS) return
  g[y] = row.slice(0, x) + c + row.slice(x + 1)
}
const fillRect = (g: string[], x: number, y: number, w: number, h: number, c: string) => {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(g, i, j, c)
}

/** Any empty pixel touching a coloured one becomes outline. */
function outlined(g: string[]): string[] {
  const out = [...g]
  g.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c !== '.') return
      const near = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx = 0, dy = 0]) => {
        const n = g[y + dy]?.[x + dx]
        return n !== undefined && n !== '.' && n !== 'K'
      })
      if (near) set(out, x, y, 'K')
    }),
  )
  return out
}

// 3×5 digits for the race bibs and the km sign.
const DIGITS: Record<string, string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '5': ['###', '#..', '###', '..#', '###'],
}
function digits(g: string[], text: string, left: number, top: number, c: Colour) {
  ;[...text].forEach((d, i) =>
    (DIGITS[d] ?? []).forEach((line, y) =>
      [...line].forEach((p, x) => p === '#' && set(g, left + i * 4 + x, top + y, c)),
    ),
  )
}

/** A race bib with a coloured band and the distance on it. */
function bib(text: string, band: Colour): string[] {
  const g = blank()
  fillRect(g, 1, 2, 14, 12, 'K')
  fillRect(g, 2, 3, 12, 10, 'W')
  fillRect(g, 2, 3, 12, 2, band)
  set(g, 3, 3, 'W')
  set(g, 12, 3, 'W')
  const width = text.length * 4 - 1
  digits(g, text, 2 + Math.floor((12 - width) / 2), 6, 'K')
  return g
}

/** A green km sign on a post. */
function kmSign(text: string): string[] {
  const g = blank()
  fillRect(g, 1, 2, 14, 9, 'K')
  fillRect(g, 2, 3, 12, 7, 'N')
  digits(g, text, 2 + Math.floor((12 - (text.length * 4 - 1)) / 2), 4, 'W')
  fillRect(g, 6, 11, 4, 4, 'K')
  fillRect(g, 7, 11, 2, 3, 'T')
  return g
}

/** A crescent moon and a small star. */
function moon(): string[] {
  const g = blank()
  for (let y = 0; y < BADGE_PIXELS; y++)
    for (let x = 0; x < BADGE_PIXELS; x++) {
      const outer = (x - 7) ** 2 + (y - 8.5) ** 2 <= 5.6 ** 2
      const bite = (x - 10.2) ** 2 + (y - 6.5) ** 2 <= 4.8 ** 2
      if (outer && !bite) set(g, x, y, 'Y')
    }
  for (const [x, y] of [
    [12, 11],
    [11, 12],
    [12, 12],
    [13, 12],
    [12, 13],
  ] as const)
    set(g, x, y, 'W')
  return outlined(g)
}

/** A leaf with a darker middle line, for runs kept truly easy. */
function leaf(): string[] {
  const g = blank()
  for (let y = 0; y < BADGE_PIXELS; y++)
    for (let x = 0; x < BADGE_PIXELS; x++) {
      const along = (x - 8 - (y - 7.5)) / Math.SQRT2
      const across = (x - 8 + (y - 7.5)) / Math.SQRT2
      if ((along / 7) ** 2 + (across / 3.9) ** 2 <= 1)
        set(g, x, y, Math.abs(across) < 0.6 ? 'n' : 'N')
    }
  set(g, 2, 13, 'n')
  set(g, 1, 14, 'n')
  return outlined(g)
}

const SHOE = [
  '................',
  '................',
  '................',
  '..KKKK..........',
  '..KRRK..........',
  '..KRRRKK........',
  '..KRRWRRKK......',
  '..KRRRWRRRKK....',
  '..KRRRRWRRRRKK..',
  '.KRRRRRRRRRRRRK.',
  '.KRRRRRRRRRRRRK.',
  '.KWWWWWWWWWWWWK.',
  '.KKKKKKKKKKKKKK.',
  '................',
  '................',
  '................',
]

const TROPHY = [
  '................',
  '................',
  '...KKKKKKKKKK...',
  '.KKKGWGGGGGgKKK.',
  '.K.KGWGGGGGgK.K.',
  '.K.KGWGGGGGgK.K.',
  '..KKGGGGGGGgKK..',
  '....KGGGGGgK....',
  '.....KGGGgK.....',
  '......KGgK......',
  '......KGgK......',
  '.....KKKKKK.....',
  '....KggggggK....',
  '....KKKKKKKK....',
  '................',
  '................',
]

const MOUNTAIN = [
  '................',
  '................',
  '........K.......',
  '........KRR.....',
  '........KRRR....',
  '........K.......',
  '.......KWK......',
  '......KWWWK.....',
  '.....KWWSWWK....',
  '....KSWSSSWSK...',
  '...KSSSSSSSSSK..',
  '..KSSSSSSSSSSSK.',
  '.KSSSSSSSSSSSSSK',
  'KKKKKKKKKKKKKKKK',
  '................',
  '................',
]

const CALENDAR = [
  '................',
  '...K........K...',
  '.KKKKKKKKKKKKKK.',
  '.KRRRRRRRRRRRRK.',
  '.KRRRRRRRRRRRRK.',
  '.KKKKKKKKKKKKKK.',
  '.KWWWWWWWWWWWWK.',
  '.KWWWWWWWWWnnWK.',
  '.KWWWWWWWWnnWWK.',
  '.KWWnnWWWnnWWWK.',
  '.KWWWnnWnnWWWWK.',
  '.KWWWWnnnWWWWWK.',
  '.KWWWWWnWWWWWWK.',
  '.KKKKKKKKKKKKKK.',
  '................',
  '................',
]

const FLAME = [
  '................',
  '.......K........',
  '......KOK.......',
  '......KOOK......',
  '.....KOOOK......',
  '.....KOOOOK.....',
  '....KOOYOOK.....',
  '...KOOOYOOOK....',
  '...KOOYYYOOK.K..',
  '..KOOYYYYOOOKOK.',
  '..KOOYYYYYOOOOK.',
  '..KOOYYWYYYOOK..',
  '...KOYYWWYYOK...',
  '....KOYYYYOK....',
  '.....KKKKKK.....',
  '................',
]
const BLUE_FLAME = FLAME.map((row) => row.replaceAll('O', 'B').replaceAll('Y', 'C'))

/** Every badge's picture, as rows of palette letters ('.' is see-through). */
export const BADGE_ICONS: Record<BadgeId, readonly string[]> = {
  'first-run': SHOE,
  'run-5k': bib('5', 'B'),
  'run-10k': bib('10', 'N'),
  'run-half': bib('21', 'R'),
  'total-100': kmSign('100'),
  'total-500': TROPHY,
  'climb-1000': MOUNTAIN,
  'week-1': CALENDAR,
  'streak-4': FLAME,
  'streak-12': BLUE_FLAME,
  'rest-10': moon(),
  'easy-10': leaf(),
}

/** The rectangles of one badge, in colour when earned, a grey outline when not. */
export function pixelBadge(id: BadgeId, earned: boolean): PixelRect[] {
  const colour = (c: string) =>
    earned ? PALETTE[c as Colour] : c === 'K' ? LOCKED_LINE : LOCKED_FILL
  const out: PixelRect[] = []
  BADGE_ICONS[id].forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const c = row[x] ?? '.'
      let w = 1
      while (row[x + w] === c) w++
      if (c !== '.') out.push({ x, y, w, fill: colour(c) })
      x += w
    }
  })
  return out
}

export const PALETTE_LETTERS = Object.keys(PALETTE)
