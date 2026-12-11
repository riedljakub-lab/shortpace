import { useEffect, useRef, useState } from 'react'

/*
 * Training data at a glance: rings, the week as day tiles, a line for the hero card and
 * stacked bars. Each has a text equivalent for screen readers.
 */

/** Progress as a ring with the value in the middle. */
export function ProgressRing({
  value,
  text,
  label,
  size = 48,
  stroke = 5,
  tone = 'accent',
}: {
  /** 0 to 1 */
  value: number
  text?: string
  label: string
  size?: number
  stroke?: number
  tone?: 'accent' | 'highlight'
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <span
      role="img"
      aria-label={label}
      className="relative inline-flex shrink-0 items-center justify-center"
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          fill="none"
          className="stroke-heat-1"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          className={tone === 'highlight' ? 'stroke-highlight' : 'stroke-accent'}
        />
      </svg>
      <span aria-hidden="true" className="absolute text-xs font-bold tabular-nums">
        {text ?? `${Math.round(v * 100)}%`}
      </span>
    </span>
  )
}

export type DayState = 'done' | 'today' | 'planned' | 'rest' | 'missed'
export type DayTile = { day: string; full: string; value?: string; state: DayState }

const DAY_WORDS: Record<DayState, string> = {
  done: 'done',
  today: 'today',
  planned: 'planned',
  rest: 'rest day',
  missed: 'missed',
}

const DAY_STYLE: Record<DayState, string> = {
  done: 'bg-accent-soft text-ink',
  today: 'relative bg-accent text-on-accent shadow-[0_8px_18px_-10px_rgba(15,55,43,0.7)]',
  planned: 'border-[1.5px] border-dashed border-control text-muted',
  rest: 'bg-canvas text-muted',
  missed: 'bg-highlight-soft text-danger ring-[1.5px] ring-highlight ring-inset',
}

/** The week as seven tiles. Read aloud as "Tuesday: 8 km, done". */
export function DayPills({ days, label = 'This week' }: { days: DayTile[]; label?: string }) {
  return (
    <ul aria-label={label} className="grid grid-cols-7 gap-1 sm:gap-2">
      {days.map((d) => (
        <li
          key={d.full}
          aria-label={`${d.full}: ${d.value ? `${d.value}, ` : ''}${DAY_WORDS[d.state]}`}
          className={`flex min-h-15 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-2 text-center ${DAY_STYLE[d.state]}`}
        >
          <span
            aria-hidden="true"
            className="text-[11px] leading-4 font-bold tracking-[0.06em] uppercase"
          >
            {d.day}
          </span>
          <span aria-hidden="true" className="text-sm font-bold tabular-nums">
            {d.state === 'rest' ? 'Rest' : (d.value ?? '•')}
          </span>
          {d.state === 'today' ? (
            <span
              aria-hidden="true"
              className="absolute bottom-1.5 size-1.5 rounded-full bg-highlight"
            />
          ) : null}
        </li>
      ))}
    </ul>
  )
}

/**
 * Daily values as a glowing vermilion line for the hero card; days after `today` show the plan,
 * dotted. `label` is read aloud, so it should hold the numbers.
 */
export function TrendLine({
  values,
  plan = [],
  labels,
  today,
  now = true,
  planAll = false,
  format = String,
  label,
  height = 180,
  doneLabel = 'Logged',
  planLabel = 'Planned',
}: {
  values: (number | null)[]
  plan?: number[]
  labels: string[]
  today: number
  /** false: a week that is over, so no day is called Today. */
  now?: boolean
  /** Draw the plan as its own line over every day, not only the days ahead. */
  planAll?: boolean
  /** How a value is written over its dot, e.g. with a sign. */
  format?: (v: number) => string
  label: string
  height?: number
  doneLabel?: string
  planLabel?: string
}) {
  // Drawn at its real width, so text and dots keep their size on a phone and on a wide screen.
  const box = useRef<HTMLElement>(null)
  const [width, setWidth] = useState(640)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setWidth(Math.round(entry.contentRect.width))
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const padX = 24
  const padTop = 28
  const padBottom = 28
  const n = values.length
  const all = [...values, ...plan].filter((v): v is number => v != null)
  const max = Math.max(...all, 1)
  // Below zero too (a gap faster than goal), so the scale runs from the lowest value up.
  const min = Math.min(0, ...all)
  // Many points: every few labels and only the latest number, so nothing overlaps.
  // As many labels as fit (about 80 px each), counted back from the latest.
  const fit = Math.max(2, Math.floor((width - padX * 2) / 80))
  const step = n > fit ? Math.ceil(n / fit) : 1
  const shown = (i: number) => step === 1 || (n - 1 - i) % step === 0
  const dots = n <= 14
  const x = (i: number) => padX + (i * (width - padX * 2)) / Math.max(1, n - 1)
  const y = (v: number) =>
    padTop + (1 - (v - min) / (max - min || 1)) * (height - padTop - padBottom)
  const done: string[] = []
  const ahead: string[] = []
  values.forEach((v, i) => {
    if (i <= today && v != null) done.push(`${x(i)},${y(v)}`)
    if (planAll) ahead.push(`${x(i)},${y(plan[i] ?? 0)}`)
    else if (i >= today) ahead.push(`${x(i)},${y(i === today ? (v ?? 0) : (plan[i] ?? 0))}`)
  })
  return (
    <figure ref={box}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={label}
        className="block h-auto w-full overflow-visible"
      >
        {[0.25, 0.5, 0.75, 1].map((g) => {
          const gy = padTop + (1 - g) * (height - padTop - padBottom)
          return (
            <line
              key={g}
              x1={padX}
              x2={width - padX}
              y1={gy}
              y2={gy}
              className="stroke-hero-line"
            />
          )
        })}
        <polyline
          points={ahead.join(' ')}
          fill="none"
          strokeWidth="2"
          strokeDasharray="2 6"
          strokeLinecap="round"
          className="stroke-on-hero-muted opacity-70"
        />
        <polyline
          points={done.join(' ')}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-highlight opacity-45 blur-[6px]"
        />
        <polyline
          points={done.join(' ')}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-highlight"
        />
        {values.map((v, i) =>
          i <= today && v != null ? (
            <g key={i}>
              {i === today && now ? (
                <circle
                  cx={x(i)}
                  cy={y(v)}
                  r="13"
                  fill="none"
                  strokeWidth="1.5"
                  className="stroke-highlight opacity-50"
                />
              ) : null}
              <circle
                visibility={dots || i === n - 1 ? undefined : 'hidden'}
                cx={x(i)}
                cy={y(v)}
                r={i === today && now ? 6 : 4}
                strokeWidth={i === today && now ? 0 : 2.5}
                className={i === today && now ? 'fill-highlight' : 'fill-hero stroke-highlight'}
              />
              <text
                visibility={(step === 1 && dots) || i === n - 1 ? undefined : 'hidden'}
                x={x(i)}
                y={y(v) - 14}
                textAnchor="middle"
                className="fill-on-hero text-xs font-semibold"
              >
                {format(v)}
              </text>
            </g>
          ) : null,
        )}
        {labels.map((l, i) => (
          <text
            key={i}
            visibility={shown(i) ? undefined : 'hidden'}
            x={x(i)}
            y={height - 6}
            textAnchor="middle"
            className={`text-xs ${i === today && now ? 'fill-on-hero font-bold' : 'fill-on-hero-muted'}`}
          >
            {i === today && now ? 'Today' : l}
          </text>
        ))}
      </svg>
      <figcaption className="mt-2 flex flex-wrap items-center gap-4 text-xs text-on-hero-muted">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="w-4 rounded-sm border-t-3 border-highlight" />
          {doneLabel}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="w-4 border-t-2 border-dotted border-on-hero-muted" />
          {planLabel}
        </span>
      </figcaption>
    </figure>
  )
}

export type BarDay = {
  /** One letter under the bar. */
  label: string
  /** Read aloud and shown on hover. */
  full: string
  easy: number
  long: number
  hard: number
  planned: number
  today?: boolean
  ahead?: boolean
}

const SEGMENTS = [
  { id: 'easy', name: 'Zone 2', fill: 'bg-chart-easy' },
  { id: 'long', name: 'Long', fill: 'bg-chart-long' },
  { id: 'hard', name: 'Hard', fill: 'bg-chart-hard' },
] as const

/**
 * Km per day, stacked by how hard, with the average so far as a dashed line. Days ahead show the
 * plan as outlines. Every bar is also read aloud.
 */
export function DayBars({
  days,
  label,
  height = 160,
}: {
  days: readonly BarDay[]
  label: string
  height?: number
}) {
  const ran = (d: BarDay) => d.easy + d.long + d.hard
  const total = (d: BarDay) => (d.ahead ? d.planned : ran(d))
  const max = Math.max(...days.map(total), 1)
  const px = (v: number) => Math.max(4, Math.round((v / max) * (height - 8)))
  const done = days.filter((d) => !d.ahead)
  const avg = done.length ? done.reduce((s, d) => s + ran(d), 0) / done.length : 0
  const km = (v: number) => Math.round(v * 10) / 10
  return (
    <figure className="flex min-w-0 flex-col gap-3">
      <figcaption className="flex flex-wrap items-center gap-4 text-xs text-muted">
        {SEGMENTS.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className={`size-2.5 rounded-[3px] ${s.fill}`} />
            {s.name}
          </span>
        ))}
      </figcaption>
      <div
        role="img"
        aria-label={`${label}. ${days
          .map((d) => `${d.full} ${km(total(d))} km${d.ahead ? ' planned' : ''}`)
          .join(', ')}`}
        className="relative grid auto-cols-fr grid-flow-col items-end gap-1 border-b border-line sm:gap-1.5"
        style={{ height }}
      >
        {days.map((d) => (
          <span
            key={d.full}
            title={`${d.full}: ${km(total(d))} km${d.ahead ? ' planned' : ''}`}
            className="flex h-full flex-col-reverse gap-0.5"
          >
            {!total(d) ? (
              <span className="h-1 rounded-sm bg-line" />
            ) : d.ahead ? (
              <span
                className="rounded-sm border-[1.5px] border-dashed border-control"
                style={{ height: px(d.planned) }}
              />
            ) : (
              SEGMENTS.map((s) =>
                d[s.id] ? (
                  <span
                    key={s.id}
                    className={`rounded-sm ${s.fill}`}
                    style={{ height: px(d[s.id]) }}
                  />
                ) : null,
              )
            )}
          </span>
        ))}
        {avg ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-chart-grid"
            style={{ bottom: px(avg) }}
          >
            <span className="absolute right-0 bottom-0.5 text-[11px] text-muted">
              avg {Math.round(avg)} km
            </span>
          </span>
        ) : null}
      </div>
      <div
        aria-hidden="true"
        className="grid auto-cols-fr grid-flow-col gap-1 text-center text-xs text-muted sm:gap-1.5"
      >
        {days.map((d) => (
          <span key={d.full} className={d.today ? 'font-bold text-ink' : undefined}>
            {d.label}
            {d.today ? (
              <span className="mx-auto mt-0.5 block size-1.5 rounded-full bg-highlight" />
            ) : null}
          </span>
        ))}
      </div>
    </figure>
  )
}
