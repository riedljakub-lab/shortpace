import type { ReactNode } from 'react'
import { labelOf } from '../../config/runTypes'
import { formatShortDate, WEEKDAY_IDS, weekdayLabel } from '../../domain/dates'
import type { DayState } from '../../domain/dayState'
import { monthName } from '../../domain/month'
import { addMonths } from '../../domain/range'
import type { DayPlan } from '../../domain/plan'
import type { Run } from '../../domain/types'
import { Button } from '../../ui/Button'
import { TagIcon } from '../../ui/RunTag'
import { sessionTag } from '../plan/sessionText'

export interface MonthDay {
  date: string
  /** null: no plan is known for this day (before the stored history). */
  plan: DayPlan | null
  runs: readonly Run[]
  state: DayState
}

/** The design's day tiles: done green, missed vermilion, planned dashed, rest plain. */
const TILE: Record<DayState, string> = {
  done: 'bg-accent-soft text-accent',
  missed: 'bg-highlight-soft text-danger ring-[1.5px] ring-highlight ring-inset',
  planned: 'border-[1.5px] border-dashed border-control text-muted',
  rest: 'bg-canvas text-muted',
}
const WORDS: Record<DayState, string> = {
  done: 'done',
  missed: 'missed',
  planned: 'planned',
  rest: 'rest day',
}

/** A month at a glance. Tap a day to see it; the numbers are there, not in the tiles. */
export function MonthGrid({
  month,
  days,
  today,
  selected,
  limits,
  onMonth,
  onSelect,
  footer,
}: {
  /** The first day of the month shown. */
  month: string
  /** Every day of every week touching the month. */
  days: readonly MonthDay[]
  today: string
  selected: string
  /** The first and last month there is something to show for. */
  limits: { first: string; last: string }
  onMonth: (month: string) => void
  onSelect: (date: string) => void
  /** Under the calendar, in the same card. */
  footer?: ReactNode
}) {
  const title = monthName(month)
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-surface p-3 shadow-card sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            aria-label="Previous month"
            disabled={month <= limits.first}
            onClick={() => onMonth(addMonths(month, -1))}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Next month"
            disabled={month >= limits.last}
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
        {days.map(({ date, plan, runs, state }) => {
          // What the plan asks for; on an unplanned running day, what they did.
          const planned = plan && !plan.free ? sessionTag(plan.session) : null
          const done = runs[0] ? labelOf(runs[0]) : null
          const icon = planned && planned !== 'rest' ? planned : done
          const isToday = date === today
          const what = !plan && !runs.length ? 'no plan' : WORDS[state]
          return (
            <li key={date}>
              <button
                type="button"
                disabled={!plan && !runs.length}
                aria-pressed={selected === date}
                aria-current={isToday ? 'date' : undefined}
                aria-label={`${formatShortDate(date)}: ${plan && !plan.free ? `${plan.session.title}, ` : ''}${what}`}
                onClick={() => onSelect(date)}
                className={`flex min-h-16 w-full flex-col items-center gap-1 rounded-lg px-0.5 py-1.5 tabular-nums disabled:opacity-35 ${
                  isToday ? 'bg-accent text-on-accent shadow-card' : TILE[state]
                } ${date.slice(0, 7) === month.slice(0, 7) ? '' : 'opacity-55'} ${
                  selected === date ? 'outline-2 outline-offset-1 outline-highlight' : ''
                }`}
              >
                <span className="text-sm font-bold">{Number(date.slice(8))}</span>
                {icon ? <TagIcon id={icon} /> : null}
              </button>
            </li>
          )
        })}
      </ol>
      <p aria-hidden="true" className="flex flex-wrap gap-4 text-xs text-muted">
        {(['done', 'missed', 'planned'] as const).map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5 capitalize">
            <span className={`size-3 rounded-[4px] ${TILE[s]}`} />
            {WORDS[s]}
          </span>
        ))}
      </p>
      {footer ? <div className="border-t border-hairline pt-3">{footer}</div> : null}
    </div>
  )
}
