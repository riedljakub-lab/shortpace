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
  label,
  height = 180,
  doneLabel = 'Logged',
  planLabel = 'Planned',
}: {
  values: (number | null)[]
  plan?: number[]
  labels: string[]
  today: number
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
  const x = (i: number) => padX + (i * (width - padX * 2)) / Math.max(1, n - 1)
  const y = (v: number) => padTop + (1 - v / max) * (height - padTop - padBottom)
  const done: string[] = []
  const ahead: string[] = []
  values.forEach((v, i) => {
    if (i <= today && v != null) done.push(`${x(i)},${y(v)}`)
    if (i >= today) ahead.push(`${x(i)},${y(i === today ? (v ?? 0) : (plan[i] ?? 0))}`)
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
              {i === today ? (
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
                cx={x(i)}
                cy={y(v)}
                r={i === today ? 6 : 4}
                strokeWidth={i === today ? 0 : 2.5}
                className={i === today ? 'fill-highlight' : 'fill-hero stroke-highlight'}
              />
              <text
                x={x(i)}
                y={y(v) - 14}
                textAnchor="middle"
                className="fill-on-hero text-xs font-semibold"
              >
                {v}
              </text>
            </g>
          ) : null,
        )}
        {labels.map((l, i) => (
          <text
            key={l}
            x={x(i)}
            y={height - 6}
            textAnchor="middle"
            className={`text-xs ${i === today ? 'fill-on-hero font-bold' : 'fill-on-hero-muted'}`}
          >
            {i === today ? 'Today' : l}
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

/** Simple bars, e.g. km per week. Darker is more; the numbers are read aloud. */
export function WeekBars({
  bars,
  label,
  height = 64,
  unit = 'km',
}: {
  bars: { label: string; value: number; current?: boolean }[]
  label: string
  height?: number
  unit?: string
}) {
  const max = Math.max(...bars.map((b) => b.value), 1)
  return (
    <figure className="flex flex-col gap-1.5">
      <div
        role="img"
        aria-label={`${label}: ${bars.map((b) => `${b.label} ${b.value} ${unit}`).join(', ')}`}
        className="grid auto-cols-fr grid-flow-col items-end gap-1.5 border-b border-line"
        style={{ height }}
      >
        {bars.map((b) => (
          <span
            key={b.label}
            className={`block rounded-t-sm ${b.value ? (b.current ? 'bg-chart-hard' : 'bg-chart-long') : 'bg-line'}`}
            style={{
              height: b.value ? Math.max(4, Math.round((b.value / max) * (height - 4))) : 3,
            }}
          />
        ))}
      </div>
      <div
        aria-hidden="true"
        className="grid auto-cols-fr grid-flow-col gap-1.5 text-center text-xs text-muted tabular-nums"
      >
        {bars.map((b) => (
          <span key={b.label} className={b.current ? 'font-bold text-ink' : undefined}>
            {b.value}
          </span>
        ))}
      </div>
    </figure>
  )
}
