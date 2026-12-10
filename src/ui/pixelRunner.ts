// Pixel runners from the ShortPace design system, ported to typed code.
// A runner is drawn into a 32×48 grid in layers: scene, black outline, body (shaded on the right), extras.
// The shorts follow the level: 11 rows at level 1 (below the knee, cargo pocket), 2 rows at level 10.

export type Scene =
  'track' | 'trail' | 'city' | 'park' | 'dawn' | 'snow' | 'gym' | 'race' | 'beach' | 'home'
type Skin = 'fair' | 'light' | 'tan' | 'brown' | 'deep' | 'dark'
type HairColor = 'black' | 'brown' | 'auburn' | 'blond' | 'grey'
type Top = 'tee' | 'singlet' | 'long' | 'hoodie' | 'over'

/** Every part a runner can wear. Colours are illustration colours, not theme tokens. */
export interface PixelLook {
  bg: Scene
  skin: Skin
  hair?: 'short' | 'ponytail' | 'long' | 'bun' | 'buzz' | 'curly' | 'bald'
  hairC?: HairColor
  beardC?: HairColor
  beard?: 'full' | 'stubble'
  stache?: boolean
  top?: Top
  shirt: string
  shorts?: string
  shortStripe?: string
  shoe?: string
  shoeT?: 'road' | 'trail' | 'spike' | 'old' | 'bare' | 'super'
  sole?: string
  wide?: boolean
  /** Shoulders 1 px in each side: the women's body. */
  narrow?: boolean
  tights?: string
  socks?: string
  sockTop?: number
  sockStripe?: string
  cape?: string
  tutu?: string
  mud?: boolean
  band?: string
  band2?: string
  triStripe?: string
  star?: boolean
  old?: boolean
  hr?: boolean
  refl?: boolean
  vest?: string
  bib?: boolean
  bibLow?: boolean
  medals?: boolean
  belt?: boolean
  watch?: readonly number[]
  wrist?: string
  armband?: boolean
  armUp?: boolean
  gloves?: string
  buff?: string
  cap?: string
  phones?: string
  lamp?: boolean
  beanie?: string
  bucket?: string
  swim?: string
  shades?: boolean
  shadesUp?: boolean
  dog?: boolean
  poles?: boolean
}

const INK = '#1d2b26'
const W = 32
const H = 48
const SKIN: Record<Skin, string> = {
  fair: '#ffdbac',
  light: '#f1c27d',
  tan: '#e0ac69',
  brown: '#c68642',
  deep: '#8d5524',
  dark: '#5c3a21',
}
const HAIR: Record<HairColor, string> = {
  black: '#1b1b1b',
  brown: '#4a2c17',
  auburn: '#a0522d',
  blond: '#d9b44a',
  grey: '#9aa0a6',
}
const SLEEVE: Record<Top, number> = { tee: 2, singlet: 0, long: 8, hoodie: 8, over: 3 }

type Pt = readonly [number, number]

function rgb(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16)
  return [n >> 16, (n >> 8) & 255, n & 255]
}
function hex(a: readonly number[]): string {
  return (
    '#' +
    a.map((v) => ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2)).join('')
  )
}
/** Darker by a fraction. */
export const dk = (c: string, f: number) => hex(rgb(c).map((v) => v * (1 - f)))
const mix = (a: string, b: string, f: number) => {
  const y = rgb(b)
  return hex(rgb(a).map((v, i) => v + ((y[i] ?? v) - v) * f))
}
const cycle = (list: readonly string[], i: number) => list[i % list.length] ?? INK

class Grid {
  readonly g = new Map<string, string>()
  r(x: number, y: number, w: number, h: number, c: string) {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++)
        if (i >= 0 && i < W && j >= 0 && j < H) this.g.set(`${i},${j}`, c)
  }
  p(x: number, y: number, c: string) {
    this.r(x, y, 1, 1, c)
  }
  d(x: number, y: number) {
    this.g.delete(`${x},${y}`)
  }
  ps(list: readonly Pt[], c: string) {
    for (const [x, y] of list) this.p(x, y, c)
  }
}

const SCENES: Record<Scene, (b: Grid) => void> = {
  track: (b) => {
    b.r(0, 0, 32, 48, '#cfe0e6')
    b.r(0, 33, 32, 11, '#9fb3ba')
    for (let x = 1; x < 32; x += 3)
      for (let y = 35; y < 43; y += 3)
        b.p(x + (y % 2), y, cycle(['#e8392b', '#f7f2ea', '#1e4fd6', '#f4b400'], x + y))
    b.r(0, 44, 32, 4, '#c8553d')
    for (let x = 0; x < 32; x += 4) b.r(x, 46, 2, 1, '#f7f2ea')
  },
  trail: (b) => {
    b.r(0, 0, 32, 48, '#e2ecd9')
    for (let x = 0; x < 32; x++) {
      const h = Math.round(24 + Math.abs(x - 9) * 0.6)
      b.r(x, h, 1, 44 - h, '#a9c39b')
    }
    for (let x = 0; x < 32; x++) {
      const h = Math.min(43, Math.round(34 + Math.abs(x - 25) * 0.5))
      b.r(x, h, 1, 44 - h, '#6f9a64')
    }
    b.r(0, 44, 32, 4, '#8a6a45')
    b.ps(
      [
        [3, 46],
        [14, 45],
        [26, 47],
        [21, 45],
      ],
      '#6b5034',
    )
  },
  city: (b) => {
    b.r(0, 0, 32, 48, '#33415e')
    b.ps(
      [
        [4, 3],
        [11, 6],
        [27, 14],
        [19, 2],
        [8, 12],
      ],
      '#f7f2ea',
    )
    b.r(25, 6, 3, 3, '#f4e3b0')
    const towers: readonly (readonly [number, number, number])[] = [
      [0, 26, 6],
      [6, 20, 5],
      [11, 30, 4],
      [23, 24, 5],
      [28, 18, 4],
    ]
    for (const [tx, ty, tw] of towers) {
      b.r(tx, ty, tw, 44 - ty, '#1f2a40')
      for (let y = ty + 2; y < 43; y += 3)
        for (let x = tx + 1; x < tx + tw - 1; x += 2) if ((x * 7 + y) % 3) b.p(x, y, '#f4c95d')
    }
    b.r(0, 44, 32, 4, '#5b6270')
    b.r(0, 44, 32, 1, '#8a8f98')
  },
  park: (b) => {
    b.r(0, 0, 32, 48, '#dcebf0')
    b.r(3, 30, 2, 14, '#7a5230')
    b.r(0, 20, 8, 11, '#5f9a55')
    b.r(1, 18, 6, 2, '#5f9a55')
    b.ps(
      [
        [2, 22],
        [5, 25],
        [3, 28],
      ],
      '#7cb86d',
    )
    b.r(25, 36, 5, 8, '#7cb86d')
    b.r(26, 34, 3, 2, '#7cb86d')
    b.r(0, 44, 32, 4, '#6fae5a')
    b.ps(
      [
        [8, 45],
        [22, 46],
        [29, 45],
        [15, 47],
      ],
      '#f4b400',
    )
  },
  dawn: (b) => {
    b.r(0, 0, 32, 16, '#3b3f6b')
    b.r(0, 16, 32, 14, '#a8587a')
    b.r(0, 30, 32, 14, '#f0a35e')
    b.r(24, 36, 6, 8, '#ffd07a')
    b.r(25, 35, 4, 1, '#ffd07a')
    b.ps(
      [
        [5, 3],
        [14, 5],
        [22, 2],
        [28, 9],
      ],
      '#f7f2ea',
    )
    b.r(0, 44, 32, 4, '#3a3a46')
  },
  snow: (b) => {
    b.r(0, 0, 32, 48, '#d9e4ec')
    for (let i = 0; i < 24; i++) b.p((i * 11 + 3) % 32, (i * 7 + 2) % 40, '#ffffff')
    b.r(0, 38, 6, 6, '#c6d4de')
    b.r(27, 36, 5, 8, '#c6d4de')
    b.r(0, 44, 32, 4, '#f4f7f9')
    b.r(0, 44, 32, 1, '#c6d4de')
  },
  gym: (b) => {
    b.r(0, 0, 32, 48, '#e6ddd0')
    b.r(0, 32, 32, 12, '#d6cbbb')
    b.r(1, 26, 30, 1, '#8a8f98')
    for (const x of [1, 2, 28, 29]) b.r(x, 24, 1, 5, '#2c2c2a')
    b.r(0, 44, 32, 4, '#3b3b3b')
    b.ps(
      [
        [4, 46],
        [12, 45],
        [25, 46],
      ],
      '#4a4a4a',
    )
  },
  race: (b) => {
    b.r(0, 0, 32, 48, '#e8eef2')
    b.r(0, 2, 32, 1, '#8a8f98')
    for (let x = 0; x < 32; x += 4) {
      const c = cycle(['#e8392b', '#f4b400', '#2a9d8f', '#1e88e5'], x / 4)
      b.r(x, 3, 3, 1, c)
      b.p(x + 1, 4, c)
    }
    b.r(0, 36, 32, 8, '#c9d3d9')
    b.r(0, 44, 32, 4, '#6b6f76')
    for (let x = 0; x < 32; x++) b.p(x, 44 + (x % 2), x % 2 ? '#f7f2ea' : '#1b1b1b')
  },
  beach: (b) => {
    b.r(0, 0, 32, 48, '#cfe8f5')
    b.r(24, 4, 4, 4, '#ffd07a')
    b.r(0, 33, 32, 11, '#4aa3c8')
    b.ps(
      [
        [3, 35],
        [4, 35],
        [17, 38],
        [18, 38],
        [27, 34],
        [11, 41],
      ],
      '#e6f4fa',
    )
    b.r(0, 44, 32, 4, '#ecd29b')
    b.ps(
      [
        [6, 46],
        [20, 45],
      ],
      '#d9bb7d',
    )
  },
  home: (b) => {
    b.r(0, 0, 32, 48, '#f0d9c2')
    b.r(2, 6, 8, 10, '#bfe3f2')
    b.r(5, 6, 1, 10, '#f7f2ea')
    b.r(2, 10, 8, 1, '#f7f2ea')
    b.r(0, 33, 32, 11, '#b5523b')
    b.r(0, 30, 4, 14, '#9a4330')
    b.r(28, 30, 4, 14, '#9a4330')
    b.r(0, 44, 32, 4, '#9a7b5a')
  },
}

/** Level 1 = 11 rows of shorts, level 10 = 2 rows. */
export function shortsRows(level: number): number {
  return 12 - Math.max(1, Math.min(10, Math.round(level || 1)))
}

function drawRunner(c: PixelLook, len: number): [Grid, Grid] {
  const S = new Grid()
  const FX = new Grid()
  const sk = SKIN[c.skin]
  const hc = HAIR[c.hairC ?? 'black']
  const t = c.shirt
  const wide = (c.wide ? 1 : 0) - (c.narrow ? 1 : 0)
  const tl = 11 - wide
  const tr = 20 + wide
  const top = c.top ?? 'tee'
  if (c.cape) S.r(tl - 2, 15, tr - tl + 5, 13, c.cape)
  if (top === 'hoodie') S.r(9, 12, 14, 4, dk(t, 0.25))
  if (c.hair === 'long') {
    S.r(9, 6, 1, 10, hc)
    S.r(22, 6, 1, 10, hc)
  }
  if (c.hair === 'ponytail')
    S.ps(
      [
        [22, 4],
        [22, 5],
        [23, 5],
        [23, 6],
        [23, 7],
        [24, 8],
        [24, 9],
        [23, 10],
        [24, 10],
      ],
      hc,
    )
  const leg = c.tights ?? sk
  S.r(11, 24, 3, 18, leg)
  S.r(18, 24, 3, 18, leg)
  if (!c.tights)
    S.ps(
      [
        [12, 34],
        [19, 34],
      ],
      dk(sk, 0.12),
    )
  if (c.socks && c.sockTop !== undefined) {
    const st = c.sockTop
    S.r(11, st, 3, 42 - st, c.socks)
    S.r(18, st, 3, 42 - st, c.socks)
    if (c.sockStripe)
      for (const o of [0, 2]) {
        S.r(11, st + o, 3, 1, c.sockStripe)
        S.r(18, st + o, 3, 1, c.sockStripe)
      }
  }
  const shoe = c.shoe ?? '#f8fafc'
  const shoeType = c.shoeT ?? 'road'
  const sole = c.sole ?? '#f7f2ea'
  if (shoeType === 'bare') {
    S.r(10, 42, 4, 2, sk)
    S.r(18, 42, 4, 2, sk)
    S.ps(
      [
        [11, 42],
        [19, 42],
      ],
      '#7a5230',
    )
  } else {
    const sy = shoeType === 'super' ? 40 : 42
    S.r(10, sy, 4, 43 - sy, shoe)
    S.r(18, sy, 4, 43 - sy, shoe)
    const s2 =
      shoeType === 'trail' || shoeType === 'spike'
        ? '#2c2c2a'
        : shoeType === 'old'
          ? '#b8b1a5'
          : sole
    S.r(9, 43, 5, 1, s2)
    S.r(18, 43, 5, 1, s2)
    if (shoeType === 'old') S.p(11, 42, dk(shoe, 0.3))
  }
  if (c.mud)
    S.ps(
      [
        [12, 38],
        [19, 37],
        [20, 40],
        [11, 41],
        [13, 36],
        [11, 43],
        [21, 42],
      ],
      '#7a5230',
    )
  const sc = c.shorts ?? '#1f2937'
  const end = 23 + len - 1
  S.r(11, 23, 10, 1, dk(sc, 0.15))
  S.r(11, 24, 10, 1, sc)
  for (let y = 25; y <= end; y++) {
    const fl = y >= 28 ? 2 : 1
    S.r(11 - fl, y, 10 + 2 * fl, 1, sc)
    S.r(15, y, 2, 1, dk(sc, 0.35))
  }
  if (c.shortStripe)
    for (let y = 24; y <= Math.max(24, end); y++) {
      const e = y >= 28 ? 2 : y >= 25 ? 1 : 0
      S.p(11 - e, y, c.shortStripe)
      S.p(20 + e, y, c.shortStripe)
    }
  if (len <= 2)
    S.ps(
      [
        [11, 24],
        [20, 24],
      ],
      leg,
    )
  if (len >= 9) {
    S.r(9, 29, 3, 3, dk(sc, 0.25))
    S.r(9, 29, 3, 1, dk(sc, 0.4))
  }
  if (c.tutu) {
    S.r(tl - 2, 23, tr - tl + 5, 1, c.tutu)
    for (let x = tl - 2; x <= tr + 2; x += 2) S.p(x, 24, c.tutu)
  }
  const neck: Pt[] = [
    [15, 15],
    [16, 15],
  ]
  if (top === 'singlet') {
    S.r(tl + 1, 15, tr - tl - 1, 1, t)
    S.r(tl, 16, tr - tl + 1, 7, t)
    S.ps([...neck, [15, 16], [16, 16]], sk)
  } else {
    if (top === 'over') S.r(tl - 1, 15, tr - tl + 3, 8, t)
    else S.r(tl, 15, tr - tl + 1, 8, t)
    S.ps(neck, sk)
  }
  const sleeve = SLEEVE[top]
  for (const [ax, side] of [
    [tl - 2, -1],
    [tr + 1, 1],
  ] as const) {
    if (side > 0 && c.armUp) {
      S.r(ax, 15, 2, Math.min(sleeve, 2), t)
      S.r(ax, 11, 2, 4, sk)
      S.r(ax, 11, 2, 1, c.gloves ?? sk)
      S.r(ax + 1, 7, 2, 4, '#2c2c2a')
      S.r(ax + 1, 8, 2, 2, '#8fb3ff')
      continue
    }
    S.r(ax, 15, 2, 9, sk)
    if (sleeve) S.r(ax, 15, 2, sleeve, t)
    S.r(ax, 24, 2, 1, c.gloves ?? sk)
  }
  if (top === 'hoodie') {
    S.ps(
      [
        [14, 16],
        [17, 16],
        [14, 17],
        [17, 17],
      ],
      '#f7f2ea',
    )
    S.r(13, 20, 6, 2, dk(t, 0.18))
  }
  if (c.band2) S.r(tl, 19, tr - tl + 1, 1, c.band2)
  if (c.triStripe) {
    S.r(tl, 16, 1, 7, c.triStripe)
    S.r(tr, 16, 1, 7, c.triStripe)
  }
  if (c.star) {
    S.r(15, 17, 2, 2, '#f4b400')
    S.ps(
      [
        [14, 18],
        [17, 18],
        [15, 16],
        [16, 16],
        [14, 19],
        [17, 19],
      ],
      '#f4b400',
    )
  }
  if (c.old) {
    S.ps(
      [
        [13, 17],
        [14, 17],
        [13, 18],
      ],
      mix(t, '#ffffff', 0.3),
    )
    S.r(18, 19, 2, 2, '#d8c9a8')
    S.ps(
      [
        [12, 16],
        [14, 22],
      ],
      sk,
    )
  }
  if (c.hr) S.r(tl, 18, tr - tl + 1, 1, '#2c2c2a')
  if (c.refl) {
    S.r(tl, 15, tr - tl + 1, 8, '#d6ef4a')
    S.r(tl, 18, tr - tl + 1, 1, '#e8ecef')
    S.r(tl, 21, tr - tl + 1, 1, '#e8ecef')
    S.ps([...neck, [15, 16], [16, 16]], t)
  }
  if (c.vest) {
    S.r(tl + 1, 15, 1, 8, c.vest)
    S.r(tr - 1, 15, 1, 8, c.vest)
    S.r(tl + 1, 19, tr - tl - 1, 1, c.vest)
    S.ps(
      [
        [tl + 1, 16],
        [tr - 1, 16],
        [tl + 1, 17],
        [tr - 1, 17],
      ],
      '#bfe3f2',
    )
  }
  if (c.bib) {
    const by = c.bibLow ? 19 : 17
    S.r(13, by, 6, 4, '#ffffff')
    S.r(13, by, 6, 1, '#e8392b')
    S.ps(
      [
        [14, by + 1],
        [14, by + 2],
        [16, by + 1],
        [17, by + 1],
        [17, by + 2],
        [16, by + 2],
      ],
      INK,
    )
  }
  if (c.medals) {
    S.ps(
      [
        [12, 16],
        [12, 17],
      ],
      '#e8392b',
    )
    S.p(12, 18, '#e2b13c')
    S.ps(
      [
        [15, 16],
        [15, 17],
        [16, 16],
        [16, 17],
      ],
      '#1e88e5',
    )
    S.r(15, 18, 2, 2, '#b9bec4')
    S.ps(
      [
        [19, 16],
        [19, 17],
      ],
      '#2a9d8f',
    )
    S.p(19, 18, '#c98a4b')
  }
  if (c.belt) {
    S.r(tl, 22, tr - tl + 1, 1, '#2c2c2a')
    S.p(12, 22, '#f4b400')
    S.p(18, 22, '#e8392b')
    S.p(19, 22, '#2a9d8f')
  }
  for (const d of c.watch ?? []) S.p(d < 0 ? tl - 2 : tr + 2, 23, '#2c2c2a')
  if (c.wrist) {
    S.r(tl - 2, 23, 2, 1, c.wrist)
    if (!c.armUp) S.r(tr + 1, 23, 2, 1, c.wrist)
  }
  if (c.armband) {
    S.r(tl - 2, 17, 2, 2, '#2c2c2a')
    S.p(tl - 1, 17, '#5b8def')
  }
  if (c.buff) S.r(13, 15, 6, 1, c.buff)
  // Head
  S.r(10, 4, 12, 11, sk)
  for (const [x, y] of [
    [10, 4],
    [21, 4],
    [10, 14],
    [21, 14],
  ] as const)
    S.d(x, y)
  S.ps(
    [
      [9, 9],
      [9, 10],
      [22, 9],
      [22, 10],
    ],
    sk,
  )
  const hs = c.hair
  if (hs === 'short' || hs === 'ponytail' || hs === 'long' || hs === 'bun') {
    S.r(11, 3, 10, 1, hc)
    S.r(10, 4, 12, 2, hc)
    S.ps(
      [
        [10, 6],
        [21, 6],
        [11, 6],
        [12, 6],
        [10, 7],
        [21, 7],
      ],
      hc,
    )
  }
  if (hs === 'long')
    for (let y = 6; y <= 12; y++) {
      S.p(10, y, hc)
      S.p(21, y, hc)
    }
  if (hs === 'bun') S.r(14, 1, 4, 2, hc)
  if (hs === 'buzz') {
    S.r(11, 3, 10, 1, mix(hc, sk, 0.25))
    S.r(10, 4, 12, 1, mix(hc, sk, 0.25))
  }
  if (hs === 'curly') {
    S.r(10, 2, 12, 4, hc)
    S.ps(
      [
        [9, 3],
        [9, 4],
        [9, 5],
        [9, 6],
        [22, 3],
        [22, 4],
        [22, 5],
        [22, 6],
        [10, 6],
        [21, 6],
        [11, 1],
        [12, 1],
        [15, 1],
        [16, 1],
        [19, 1],
        [20, 1],
      ],
      hc,
    )
  }
  if (hs === 'bald')
    S.ps(
      [
        [13, 6],
        [14, 6],
      ],
      mix(sk, '#ffffff', 0.35),
    )
  S.ps(
    [
      [13, 9],
      [13, 10],
      [18, 9],
      [18, 10],
    ],
    INK,
  )
  S.ps(
    [
      [12, 12],
      [19, 12],
    ],
    mix(sk, '#e8392b', 0.35),
  )
  const bc = HAIR[c.beardC ?? c.hairC ?? 'black']
  if (c.beard === 'full') {
    S.r(10, 11, 12, 3, bc)
    S.r(11, 14, 10, 1, bc)
    S.r(9, 9, 1, 3, bc)
    S.r(22, 9, 1, 3, bc)
    S.ps(
      [
        [15, 12],
        [16, 12],
      ],
      dk(bc, 0.45),
    )
  } else {
    if (c.stache) {
      S.r(14, 12, 4, 1, bc)
      S.ps(
        [
          [15, 13],
          [16, 13],
        ],
        INK,
      )
    } else
      S.ps(
        [
          [14, 12],
          [15, 13],
          [16, 13],
          [17, 12],
        ],
        INK,
      )
    if (c.beard === 'stubble')
      for (let y = 12; y <= 14; y++)
        for (let x = 11; x <= 20; x++)
          if ((x + y) % 2 && !(y === 13 && x > 13 && x < 18)) S.p(x, y, mix(sk, bc, 0.45))
  }
  if (c.band) S.r(10, 6, 12, 1, c.band)
  if (c.cap) {
    S.r(11, 2, 10, 1, c.cap)
    S.r(10, 3, 12, 3, c.cap)
    S.r(9, 6, 14, 1, dk(c.cap, 0.22))
    S.p(15, 2, dk(c.cap, 0.2))
  }
  if (c.phones) {
    S.r(11, 1, 10, 1, '#2c2c2a')
    for (let y = 2; y <= 7; y++) for (const x of y === 2 ? [10, 21] : [9, 22]) S.p(x, y, '#2c2c2a')
    S.r(8, 8, 2, 4, c.phones)
    S.r(22, 8, 2, 4, c.phones)
  }
  if (c.lamp) {
    S.r(10, 6, 12, 1, '#2c2c2a')
    S.r(14, 4, 4, 3, '#2c2c2a')
    S.ps(
      [
        [15, 5],
        [16, 5],
      ],
      '#ffe9a8',
    )
  }
  if (c.beanie) {
    S.r(11, 1, 10, 1, c.beanie)
    S.r(10, 2, 12, 4, c.beanie)
    S.r(9, 5, 14, 2, dk(c.beanie, 0.2))
    S.r(14, 0, 4, 1, '#f7f2ea')
  }
  if (c.bucket) {
    S.r(11, 2, 10, 3, c.bucket)
    S.r(8, 5, 16, 2, dk(c.bucket, 0.18))
  }
  if (c.swim) {
    S.r(11, 2, 10, 1, c.swim)
    S.r(10, 3, 12, 4, c.swim)
    S.r(11, 7, 4, 2, '#5b8def')
    S.r(17, 7, 4, 2, '#5b8def')
    S.ps(
      [
        [10, 7],
        [21, 7],
        [15, 7],
        [16, 7],
      ],
      '#2c2c2a',
    )
  }
  const shades = (y: number) => {
    S.r(12, y, 3, 2, '#2c2c2a')
    S.r(17, y, 3, 2, '#2c2c2a')
    S.ps(
      [
        [15, y],
        [16, y],
      ],
      '#2c2c2a',
    )
    S.p(12, y, '#6b7280')
  }
  if (c.shades) shades(9)
  if (c.shadesUp) shades(5)
  if (c.dog) {
    S.r(25, 39, 5, 3, '#c68642')
    S.r(28, 36, 3, 3, '#c68642')
    S.p(31, 37, '#c68642')
    S.ps(
      [
        [28, 35],
        [28, 36],
      ],
      '#8d5524',
    )
    S.p(29, 37, INK)
    S.p(31, 37, INK)
    S.ps(
      [
        [25, 42],
        [25, 43],
        [29, 42],
        [29, 43],
      ],
      '#a0662d',
    )
    S.ps(
      [
        [24, 38],
        [23, 37],
      ],
      '#a0662d',
    )
    S.p(28, 39, '#e8392b')
    FX.ps(
      [
        [23, 25],
        [23, 26],
        [24, 27],
        [24, 28],
        [25, 29],
        [25, 30],
        [26, 31],
        [26, 32],
        [27, 33],
        [27, 34],
        [28, 35],
      ],
      '#e8392b',
    )
  }
  if (c.poles) {
    FX.r(tl - 3, 22, 1, 22, '#8a8f98')
    FX.r(tr + 3, 22, 1, 22, '#8a8f98')
  }
  return [S, FX]
}

export interface PixelRect {
  x: number
  y: number
  w: number
  fill: string
}

/** Joins neighbouring pixels of one colour in a row into one rectangle. */
function rows(g: ReadonlyMap<string, string>): PixelRect[] {
  const byRow = new Map<number, number[]>()
  for (const k of g.keys()) {
    const [x, y] = k.split(',').map(Number) as [number, number]
    const list = byRow.get(y) ?? []
    list.push(x)
    byRow.set(y, list)
  }
  const out: PixelRect[] = []
  for (const [y, xs] of byRow) {
    xs.sort((a, b) => a - b)
    let i = 0
    while (i < xs.length) {
      const x = xs[i] ?? 0
      const fill = g.get(`${x},${y}`) ?? INK
      let w = 1
      while (xs[i + w] === x + w && g.get(`${x + w},${y}`) === fill) w++
      out.push({ x, y, w, fill })
      i += w
    }
  }
  return out
}

/** Every rectangle of one runner at one level, back to front. */
export function pixelRunner(look: PixelLook, level: number): PixelRect[] {
  const scene = new Grid()
  SCENES[look.bg](scene)
  const [S, FX] = drawRunner(look, shortsRows(level))
  const edge = new Map<string, string>()
  const shaded = new Map<string, string>()
  for (const [k, c] of S.g) {
    const [x, y] = k.split(',').map(Number) as [number, number]
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = x + dx
      const ny = y + dy
      const n = `${nx},${ny}`
      if (!S.g.has(n) && nx >= 0 && nx < W && ny >= 0 && ny < H) edge.set(n, INK)
    }
    // Light from the left: the rightmost pixel of each shape is a little darker.
    shaded.set(k, c !== INK && !S.g.has(`${x + 1},${y}`) ? dk(c, 0.14) : c)
  }
  return [...rows(scene.g), ...rows(edge), ...rows(shaded), ...rows(FX.g)]
}
