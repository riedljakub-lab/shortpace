// The log's date: the last seven days as day tiles (the plan's DayPills look), plus a calendar tile
// for anything older. A tile shows the km already logged; a planned day with no run is dashed.
import { useId } from 'react'
import { addDays, formatShortDate } from '../domain/dates'
import { formatKm } from '../domain/pace'

const TILE =
  'relative flex min-h-16 min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1.5 text-center transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-highlight'

export function DayPick({
  value,
  onChange,
  today,
  runs,
  planned = new Set(),
  error,
}: {
  value: string
  onChange: (date: string) => void
  today: string
  runs: readonly { date: string; distanceKm: number }[]
  /** Days with a run in the plan. */
  planned?: ReadonlySet<string>
  error?: string
}) {
  const id = useId()
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const older = value < (days[0] as string)
  const on = 'bg-accent text-on-accent shadow-[0_8px_18px_-10px_rgba(15,55,43,0.7)]'
  return (
    <fieldset
      className="flex min-w-0 flex-col gap-1.5"
      data-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : undefined}
    >
      <legend className="mb-1.5 text-sm font-semibold">Date</legend>
      <div className="grid grid-cols-8 gap-1 sm:gap-2">
        {days.map((date) => {
          const [dow = '', num = ''] = formatShortDate(date).split(' ')
          const km = runs.reduce((sum, r) => (r.date === date ? sum + r.distanceKm : sum), 0)
          const todo = !km && date < today && planned.has(date)
          const name = date === today ? 'Today, ' : date === addDays(today, -1) ? 'Yesterday, ' : ''
          return (
            <label
              key={date}
              className={`${TILE} ${
                date === value
                  ? on
                  : todo
                    ? 'border-[1.5px] border-dashed border-control text-muted'
                    : km
                      ? 'bg-accent-soft text-ink'
                      : 'bg-canvas text-ink'
              }`}
            >
              <input
                type="radio"
                name={id}
                checked={date === value}
                onChange={() => onChange(date)}
                aria-label={`${name}${formatShortDate(date)}${km ? `, ${formatKm(km)} km logged` : todo ? ', planned' : ''}`}
                className="sr-only"
              />
              <span aria-hidden="true" className="text-[10px] leading-3 font-bold uppercase">
                {dow}
              </span>
              <span aria-hidden="true" className="text-sm font-bold tabular-nums">
                {num}
              </span>
              <span aria-hidden="true" className="text-[10px] leading-3 tabular-nums">
                {km ? `${formatKm(Math.round(km * 10) / 10)}k` : ' '}
              </span>
              {date === today ? (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 size-1.5 rounded-full bg-highlight"
                />
              ) : null}
            </label>
          )
        })}
        <label className={`${TILE} ${older ? on : 'bg-canvas text-ink'}`}>
          <input
            type="date"
            max={today}
            value={value}
            aria-label={older ? `Other day, ${formatShortDate(value)}` : 'Other day'}
            onChange={(e) => e.target.value && onChange(e.target.value)}
            // Desktop browsers open the calendar only from their own icon; open it on any click.
            onClick={(e) => e.currentTarget.showPicker?.()}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
          <span aria-hidden="true" className="pointer-events-none flex flex-col items-center">
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M3 10h18M8 3v4M16 3v4" />
            </svg>
            {older ? (
              <span className="text-[10px] leading-3 font-bold">
                {formatShortDate(value).split(' ').slice(1).join(' ')}
              </span>
            ) : null}
          </span>
        </label>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}
