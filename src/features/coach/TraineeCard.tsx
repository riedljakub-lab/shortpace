import { Link } from 'react-router'
import { distanceClass } from '../../config/distances'
import { effortOf5 } from '../../config/runTypes'
import type { Trainee } from '../../data/coachDesk'
import type { Attention, RunnerOverview } from '../../domain/coachOverview'
import { formatShortDate } from '../../domain/dates'
import { formatKm, formatPace } from '../../domain/pace'
import type { Profile } from '../../domain/types'
import { Badge } from '../../ui/Badge'
import { buttonClass } from '../../ui/buttonClass'
import { CARD } from '../../ui/Card'
import { ProgressRing } from '../../ui/charts'
import { CheckIcon, ChevronRightIcon, MessageIcon } from '../../ui/icons'
import { RunnerAvatar } from '../../ui/RunnerAvatar'

const BADGE = {
  missed: (a: Attention) => (a.kind === 'missed' ? `Missed ${a.missed}` : ''),
  jump: () => 'Big jump',
  tired: () => 'Tired',
} as const

function reason(a: Attention): string {
  switch (a.kind) {
    case 'missed':
      return `${a.missed} of ${a.planned} planned runs missing in the last 7 days.`
    case 'jump':
      return `${formatKm(a.km)} km on ${formatShortDate(a.date)}, ${a.overPct}% longer than the longest run in the 30 days before (${formatKm(a.longestKm)} km).`
    case 'tired':
      return `${a.runs.length} Zone 2 runs felt hard (${a.runs
        .map((r) => `${formatShortDate(r.date)}: ${effortOf5(r.effort)}/5`)
        .join(', ')}), no rest day since.`
  }
}

/** The design's trainee card: who, this week's runs as a ring, what needs you, and two ways in. */
export function TraineeCard({
  trainee,
  profile,
  overview,
  chat,
}: {
  trainee: Trainee
  profile: Profile
  overview: RunnerOverview
  /** Where their chat lives. */
  chat: string
}) {
  const { thisWeek, attention, lastRun } = overview
  const km = formatKm(Math.round(thisWeek.km * 10) / 10)
  return (
    // The whole card opens their dashboard; Message and Open plan sit above that link.
    <article
      aria-label={trainee.nickname}
      className={`${CARD} relative flex h-full flex-col gap-4 p-5 transition-shadow hover:shadow-hero`}
    >
      <div className="flex items-center gap-3">
        <RunnerAvatar
          runner={trainee.look.runner}
          sex={trainee.sex}
          level={1}
          crop="square"
          size={44}
          decorative
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg font-semibold">
            <Link
              to={`/coach/runner/${trainee.id}`}
              className="rounded-md after:absolute after:inset-0 after:rounded-xl"
            >
              {trainee.nickname}
            </Link>
          </h3>
          <p className="truncate text-sm text-muted">
            {distanceClass(profile.distanceClass).label} · goal{' '}
            {formatPace(profile.goalPaceSecPerKm)} /km
          </p>
        </div>
        <ProgressRing
          value={thisWeek.planned ? thisWeek.done / thisWeek.planned : 0}
          text={`${thisWeek.done}/${thisWeek.planned}`}
          label={`${thisWeek.done} of ${thisWeek.planned} runs this week`}
          tone={attention.length ? 'highlight' : 'accent'}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {attention.length ? (
          attention.map((a) => (
            <Badge key={a.kind} tone={a.kind === 'tired' ? 'warning' : 'highlight'} dot>
              {BADGE[a.kind](a)}
            </Badge>
          ))
        ) : (
          <Badge tone="success" icon={<CheckIcon width={14} height={14} strokeWidth={2.5} />}>
            On track
          </Badge>
        )}
      </div>
      <div className="flex flex-col gap-1 text-sm text-muted tabular-nums">
        <p>
          {km} km this week
          {lastRun ? ` · last run ${formatShortDate(lastRun)}` : ' · no runs yet'}
        </p>
        {attention.map((a) => (
          <p key={a.kind}>{reason(a)}</p>
        ))}
      </div>
      <div className="relative z-10 mt-auto flex gap-2">
        <Link
          to={chat}
          aria-label={`Message ${trainee.nickname}`}
          className={buttonClass('secondary', 'sm')}
        >
          <MessageIcon width={16} height={16} />
          Message
        </Link>
        <Link
          to={`/coach/plan/${trainee.id}`}
          aria-label={`Open plan of ${trainee.nickname}`}
          className={buttonClass('ghost', 'sm')}
        >
          Open plan
          <ChevronRightIcon width={16} height={16} />
        </Link>
      </div>
    </article>
  )
}
