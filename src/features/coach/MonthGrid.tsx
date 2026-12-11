import { formatShortDate, mondayOf, WEEKDAY_IDS, weekdayLabel } from '../../domain/dates'
import { addMonths } from '../../domain/range'
import { formatKm } from '../../domain/pace'
import type { DayPlan } from '../../domain/plan'
import { Button } from '../../ui/Button'
import { TagIcon } from '../../ui/RunTag'
import { sessionTag } from '../plan/sessionText'

/** How many months ahead the coach can leaf. */
export const MAX_MONTHS_AHEAD = 12

const monthName = (month: string) =>
  new Date(`${month}T12:00:00Z`).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

/** A month at a glance. Today and later can be tapped to edit; what is past stays as it was. */
export function MonthGrid({
  month,
  days,
  today,
  selected,
  onMonth,
  onSelect,
}: {
  /** The first day of the month shown. */
  month: string
  /** Every day of every week touching the month. */
  days: readonly DayPlan[]
  today: string
  selected: string | null
  onMonth: (month: string) => void
  onSelect: (date: string) => void
}) {
  const first = `${today.slice(0, 7)}-01`
  const title = monthName(month)
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-surface p-3 shadow-card sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{title}</h2>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            aria-label="Previous month"
            disabled={month <= first}
            onClick={() => onMonth(addMonths(month, -1))}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Next month"
            disabled={month >= addMonths(first, MAX_MONTHS_AHEAD - 1)}
            onClick={() => onMonth(addMonths(month, 1))}
          >
            Next
          </Button>
        </div>
      </div>
      <div aria-hidden="true" className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_IDS.map((d) => (
          <span key={d} className="text-[11px] font-bold tracking-wide text-muted uppercase">
            {weekdayLabel(d).slice(0, 3)}
          </span>
        ))}
      </div>
      <ol aria-label={title} className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const tag = sessionTag(day.session)
          const km = day.session.targetKm
          const outside = day.date.slice(0, 7) !== month.slice(0, 7)
          const past = day.date < today
          // Only weeks from this one on are loaded, so earlier days stay blank rather than guessed.
          const gone = day.date < mondayOf(today)
          const what = gone
            ? 'past'
            : day.free
              ? 'free day'
              : `${day.session.title}${km === undefined ? '' : `, ${formatKm(km)} km`}`
          return (
            <li key={day.date}>
              <button
                type="button"
                disabled={past}
                aria-pressed={selected === day.date}
                aria-label={`${formatShortDate(day.date)}: ${what}`}
                onClick={() => onSelect(day.date)}
                className={`flex min-h-16 w-full flex-col items-center gap-0.5 rounded-md border px-0.5 py-1 tabular-nums ${
                  selected === day.date
                    ? 'border-accent bg-accent-soft'
                    : day.date === today
                      ? 'border-highlight bg-paper'
                      : 'border-hairline bg-paper'
                } ${past ? 'opacity-45' : 'hover:bg-accent-soft'} ${outside ? 'opacity-60' : ''}`}
              >
                <span className="text-sm font-bold">{Number(day.date.slice(8))}</span>
                {gone || day.free ? null : <TagIcon id={tag} />}
                {gone || km === undefined || day.free ? null : (
                  <span className="text-[11px] text-muted">{formatKm(km)}</span>
                )}
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
