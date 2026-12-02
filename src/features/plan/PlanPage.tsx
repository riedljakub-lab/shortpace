import { useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import { PLAN_IS_DRAFT } from '../../config/planRules'
import { addDays, formatShortDate, mondayOf, todayIso, weekdayLabel } from '../../domain/dates'
import { checkSpike, spikeMessage, type GuardMessage } from '../../domain/guard'
import { longestRecentKm } from '../../domain/history'
import { baseWeeksFor, type DayPlan } from '../../domain/plan'
import { usePlanWeeks } from '../../plan/usePlanWeeks'
import { useData } from '../../data/dataContext'
import { weekPlanFor } from '../../data/ledger'
import { useProfile } from '../../profile/profileContext'
import { useRuns } from '../../runs/runsContext'
import { progression } from '../../domain/levels'
import { Notice } from '../../ui/Notice'
import { useWallet } from '../../wallet/walletContext'
import { LevelUpGate } from '../progress/LevelUpGate'
import { Button } from '../../ui/Button'
import { GuardNotice, RestDayAlert } from '../guard/GuardNotice'
import { MAX_WEEKS_AHEAD, sessionTarget } from './sessionText'

function DayCard({
  day,
  isToday,
  warning,
}: {
  day: DayPlan
  isToday: boolean
  warning: GuardMessage | null
}) {
  const { session } = day
  const target = sessionTarget(session)
  const rest = session.kind === 'rest'
  return (
    <li
      aria-current={isToday ? 'date' : undefined}
      className={`flex gap-4 rounded-xl border p-4 ${
        isToday ? 'border-2 border-accent' : 'border-line'
      } ${session.hard ? 'bg-accent-soft' : rest ? 'bg-surface' : 'bg-canvas'}`}
    >
      <div className="w-12 shrink-0">
        <p className="font-semibold">{weekdayLabel(day.day).slice(0, 3)}</p>
        <p className="text-sm text-muted">
          {formatShortDate(day.date).split(' ').slice(1).join(' ')}
        </p>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`font-semibold ${rest ? 'text-muted' : ''}`}>{session.title}</span>
          {/* {' '} adds a real space for screen readers; the flex gap handles the visual spacing. */}
          {target ? (
            <>
              {' '}
              <span className="font-semibold tabular-nums">· {target}</span>
            </>
          ) : null}
          {session.hard ? (
            <span className="rounded-full border border-accent px-2 text-xs font-semibold text-accent">
              Key run
            </span>
          ) : null}
          {isToday ? (
            <span className="rounded-full bg-accent px-2 text-xs font-semibold text-on-accent">
              Today
            </span>
          ) : null}
        </p>
        {day.editedByCoach ? <p className="text-sm font-semibold">Edited by your coach</p> : null}
        <p className="text-sm wrap-anywhere whitespace-pre-line text-muted">{session.detail}</p>
        {warning ? (
          <div className="mt-2">
            <GuardNotice message={warning} />
          </div>
        ) : null}
      </div>
    </li>
  )
}

export function PlanPage() {
  const { profile } = useProfile()
  const { runs } = useRuns()
  const { source } = useData()
  const weeks = usePlanWeeks()
  const { events } = useWallet()
  const location = useLocation()
  const saveFailed = (location.state as { saveFailed?: boolean } | null)?.saveFailed === true
  const [weeksAhead, setWeeksAhead] = useState(0)

  if (!profile) return <Navigate to="/onboarding" replace />

  const today = todayIso()
  const weekOf = addDays(mondayOf(today), weeksAhead * 7)
  const recentLongest = longestRecentKm({
    profile,
    runs,
    onDate: weeksAhead === 0 ? today : weekOf,
  })
  const plan = weekPlanFor(weeks, { profile, weekOf, longestRecentKm: recentLongest })
  // Spike guard on planned runs too (rare: the generator already stays within +10%).
  const warningFor = (day: DayPlan) =>
    // The coach decides: no warning about a session they edited.
    day.editedByCoach || day.session.targetKm === undefined
      ? null
      : spikeMessage(
          day.session.targetKm,
          checkSpike(day.session.targetKm, recentLongest),
          'planned',
        )
  const firstDay = plan.days[0]?.date ?? weekOf
  const lastDay = plan.days[6]?.date ?? weekOf
  const buildStartsInWeek = baseWeeksFor(profile) + 1

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Your plan</h1>
        {PLAN_IS_DRAFT ? (
          <p className="self-start rounded-full border border-warning bg-warning-soft px-3 py-1 text-sm font-semibold text-ink">
            Draft plan, coach review pending
          </p>
        ) : null}
      </div>

      {saveFailed ? (
        <Notice tone="warning">
          This browser didn’t let us save your profile (private mode?). It will be gone when you
          close the tab.
        </Notice>
      ) : null}

      <LevelUpGate level={progression(profile, runs, today, events).level} />

      <RestDayAlert />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">
            Week {plan.weekNumber} · {plan.phase === 'base' ? 'Base phase' : 'Build phase'}
          </h2>
          <p className="text-sm text-muted">
            {formatShortDate(firstDay)} – {formatShortDate(lastDay)}
            {weeksAhead === 0
              ? ' · this week'
              : source.kind === 'account' && !plan.id
                ? ' · preview'
                : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => setWeeksAhead((w) => Math.max(0, w - 1))}
            disabled={weeksAhead === 0}
            className="disabled:opacity-50"
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            onClick={() => setWeeksAhead((w) => Math.min(MAX_WEEKS_AHEAD, w + 1))}
            disabled={weeksAhead === MAX_WEEKS_AHEAD}
            className="disabled:opacity-50"
          >
            Next week
          </Button>
        </div>
      </div>

      <p className="text-muted">
        {plan.phase === 'base'
          ? `Easy running only, to build the habit safely. Harder sessions start in week ${buildStartsInWeek}.`
          : 'Harder sessions are never on back-to-back days. Rest days are part of the plan and earn XP.'}
      </p>

      <ol aria-label={`Week ${plan.weekNumber} sessions`} className="flex flex-col gap-3">
        {plan.days.map((day) => (
          <DayCard key={day.day} day={day} isToday={day.date === today} warning={warningFor(day)} />
        ))}
      </ol>
    </div>
  )
}
