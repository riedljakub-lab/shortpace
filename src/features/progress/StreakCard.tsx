import type { WeekStatus } from '../../domain/streak'
import { FlameIcon } from '../../ui/icons'
import { streakText, weekText } from './streakText'

/** Complete weeks in a row. Rest days never break a streak; only missed run days do. */
export function StreakCard({ week }: { week: WeekStatus }) {
  return (
    <section
      aria-labelledby="streak-heading"
      className="flex flex-col gap-3 rounded-xl border border-hairline bg-surface p-5 shadow-card"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-highlight"
        >
          <FlameIcon />
        </span>
        <h2 id="streak-heading" className="text-xl font-bold">
          Week streak
        </h2>
      </div>
      <p className="flex items-baseline gap-2">
        <span className="font-display text-5xl leading-none font-extrabold tabular-nums">
          {week.streak}
        </span>
        <span className="font-semibold text-muted">{week.streak === 1 ? 'week' : 'weeks'}</span>
      </p>
      <p className="font-semibold">{streakText(week)}</p>
      <p className="text-sm text-muted">{weekText(week)}. Rest days never break a streak.</p>
    </section>
  )
}
