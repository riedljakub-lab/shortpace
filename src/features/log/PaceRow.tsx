import { GUARD_RULES } from '../../config/guard'
import { formatPace } from '../../domain/pace'

/** '1:02 /km' over a minute, '15 s/km' under. */
function gapText(sec: number) {
  const s = Math.abs(Math.round(sec))
  return s >= 60 ? `${formatPace(s)} /km` : `${s} s/km`
}

/** The run's pace, the goal beside it and how far off it is. */
export function PaceRow({ pace, goal }: { pace: number; goal?: number }) {
  const gap = goal ? pace - goal : null
  return (
    <div
      aria-live="polite"
      className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-xl border border-hairline bg-paper px-4 py-3"
    >
      <span className="flex items-baseline gap-2">
        <span className="text-sm font-semibold">Pace</span>
        <span className="font-display text-2xl font-bold tabular-nums">{formatPace(pace)} /km</span>
      </span>
      {goal && gap !== null ? (
        <span className="text-sm text-muted tabular-nums">
          Goal {formatPace(goal)} /km ·{' '}
          <strong className="font-semibold text-ink">
            {Math.abs(gap) <= GUARD_RULES.pace.onGoalSec
              ? 'on goal'
              : `${gapText(gap)} ${gap < 0 ? 'faster' : 'to go'}`}
          </strong>
        </span>
      ) : null}
    </div>
  )
}
