import { ON_GOAL_SEC, PACE_QUIPS } from '../../config/paceQuips'
import type { LabelId } from '../../config/runTypes'
import { formatPace } from '../../domain/pace'

/** '1:02 /km' over a minute, '15 s/km' under. */
function gapText(sec: number) {
  const s = Math.abs(Math.round(sec))
  return s >= 60 ? `${formatPace(s)} /km` : `${s} s/km`
}

/** The run's pace in red, the goal beside it, how far off it is and a line for this session. */
export function PaceRow({ pace, goal, label }: { pace: number; goal?: number; label: LabelId }) {
  const gap = goal ? pace - goal : null
  const side =
    gap === null ? null : Math.abs(gap) <= ON_GOAL_SEC ? 'onGoal' : gap < 0 ? 'faster' : 'slower'
  return (
    <div
      aria-live="polite"
      className="flex flex-col gap-1 rounded-xl border border-highlight/40 bg-highlight-soft px-4 py-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="flex items-baseline gap-2">
          <span className="text-sm font-semibold">Pace</span>
          <span className="font-display text-2xl font-bold text-highlight tabular-nums">
            {formatPace(pace)} /km
          </span>
        </span>
        {goal && gap !== null ? (
          <span className="text-sm text-muted tabular-nums">
            Goal {formatPace(goal)} /km ·{' '}
            <strong className="font-semibold text-ink">
              {side === 'onGoal'
                ? 'on goal'
                : `${gapText(gap)} ${side === 'faster' ? 'faster' : 'to go'}`}
            </strong>
          </span>
        ) : null}
      </div>
      {side ? <p className="text-sm">{PACE_QUIPS[label][side]}</p> : null}
    </div>
  )
}
