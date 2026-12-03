import { useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import { PLAN_IS_DRAFT } from '../../config/planRules'
import {
  addDays,
  formatDateRange,
  formatShortDate,
  mondayOf,
  todayIso,
  weekdayLabel,
} from '../../domain/dates'
import { checkSpike, spikeMessage, type GuardMessage } from '../../domain/guard'
import { longestRecentKm } from '../../domain/history'
import { baseWeeksFor, type DayPlan, type WeekPlan } from '../../domain/plan'
import { formatKm } from '../../domain/pace'
import { weekProgress } from '../../domain/weekProgress'
import { Badge } from '../../ui/Badge'
import { Card, Eyebrow, HeroBar, HeroCard, PageHead } from '../../ui/Card'
import { DayPills, TrendLine } from '../../ui/charts'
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
import { useAchievements } from '../../progress/useAchievements'
import { streakText, weekText } from '../progress/streakText'

const WEEKDAY_FULL = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
} as const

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
      className={`grid grid-cols-[3.5rem_1fr] items-start gap-4 rounded-lg border px-4 py-3 ${
        isToday
          ? 'border-accent bg-paper ring-1 ring-accent'
          : rest
            ? 'border-dashed border-line'
            : 'border-hairline bg-paper'
      }`}
    >
      <div
        className={`flex h-13 flex-col items-center justify-center rounded-md ${
          isToday ? 'bg-accent text-on-accent' : 'bg-canvas'
        }`}
      >
        <span
          className={`text-[11px] leading-3.5 font-bold tracking-[0.06em] uppercase ${isToday ? '' : 'text-muted'}`}
        >
          {weekdayLabel(day.day).slice(0, 3)}
        </span>
        <span className="font-display text-xl leading-6 font-bold tabular-nums">
          {formatShortDate(day.date).split(' ')[1]}
          <span className="sr-only"> {formatShortDate(day.date).split(' ')[2]}</span>
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`font-semibold ${rest ? 'text-muted' : ''}`}>{session.title}</span>
          {/* {' '} adds a real space for screen readers; the flex gap handles the visual spacing. */}
          {target ? (
            <>
              {' '}
              <span className="font-semibold tabular-nums">· {target}</span>
            </>
          ) : null}
          {session.hard ? <Badge tone="solid">Key run</Badge> : null}
          {isToday ? (
            <Badge tone="highlight" dot>
              Today
            </Badge>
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

/** The hero: km this week, runs done, and a line per day against the plan. */
function ThisWeek({ plan, today }: { plan: WeekPlan; today: string }) {
  const { runs } = useRuns()
  const w = weekProgress(plan, runs, today)
  const labels = plan.days.map((d) => weekdayLabel(d.day).slice(0, 3))
  const values = w.days.map((d, i) => (i <= w.todayIndex ? d.doneKm : null))
  const todayPlan = plan.days[w.todayIndex]
  return (
    <HeroCard
      label="This week"
      eyebrow="Km this week"
      value={formatKm(w.doneKm)}
      unit="km"
      meta={
        <>
          {w.plannedRuns ? (
            <HeroBar
              value={w.doneRuns}
              goal={w.plannedRuns}
              label={`${w.doneRuns} of ${w.plannedRuns} planned runs done`}
            />
          ) : null}
          <span>
            <strong className="font-semibold text-on-hero">
              {w.doneRuns} of {w.plannedRuns} runs
            </strong>
            {w.plannedKm ? ` · ${formatKm(w.plannedKm)} km planned` : ''}
          </span>
        </>
      }
      panel={
        todayPlan ? (
          <>
            <Eyebrow onHero>Today</Eyebrow>
            <p className="mt-0.5 font-semibold">{todayPlan.session.title}</p>
            <p className="text-sm text-on-hero-muted">
              {sessionTarget(todayPlan.session) || 'Recovery is training too'}
            </p>
          </>
        ) : null
      }
    >
      <TrendLine
        values={values}
        plan={w.days.map((d) => d.plannedKm ?? 0)}
        labels={labels}
        today={Math.max(0, w.todayIndex)}
        label={`Km per day: ${w.days
          .map(
            (d, i) =>
              `${labels[i]} ${i <= w.todayIndex ? `${formatKm(d.doneKm)} km` : `${formatKm(d.plannedKm ?? 0)} km planned`}`,
          )
          .join(', ')}`}
        height={170}
      />
    </HeroCard>
  )
}

/** The week as day tiles: done, today, missed, planned, rest. */
function WeekTiles({ plan, today }: { plan: WeekPlan; today: string }) {
  const { runs } = useRuns()
  const w = weekProgress(plan, runs, today)
  return (
    <DayPills
      label={`Week ${plan.weekNumber} at a glance`}
      days={plan.days.map((dayPlan, i) => {
        const d = w.days[i]
        const km = d?.doneKm || d?.plannedKm
        return {
          day: weekdayLabel(dayPlan.day).slice(0, 3),
          full: WEEKDAY_FULL[dayPlan.day],
          value: km
            ? formatKm(km)
            : dayPlan.session.targetMin
              ? `${dayPlan.session.targetMin}′`
              : undefined,
          state: d?.state ?? 'planned',
        }
      })}
    />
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
  const achievements = useAchievements(weeks)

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

  const thisWeek = weeksAhead === 0
  return (
    <div className="flex flex-col gap-6">
      <PageHead
        eyebrow={`Week ${plan.weekNumber} · ${formatDateRange(firstDay, lastDay)}`}
        title="Your plan"
        aside={
          PLAN_IS_DRAFT ? (
            <Badge tone="warning" dot>
              Draft plan, coach review pending
            </Badge>
          ) : null
        }
      />

      {saveFailed ? (
        <Notice tone="warning">
          This browser didn’t let us save your profile (private mode?). It will be gone when you
          close the tab.
        </Notice>
      ) : null}

      <LevelUpGate
        level={progression(profile, runs, today, events).level}
        runner={profile.look.runner}
      />

      <RestDayAlert />

      {thisWeek ? <ThisWeek plan={plan} today={today} /> : null}

      <Card
        title={`Week ${plan.weekNumber} · ${plan.phase === 'base' ? 'Base phase' : 'Build phase'}`}
        subtitle={
          <>
            {formatShortDate(firstDay)} – {formatShortDate(lastDay)}
            {thisWeek ? ' · this week' : source.kind === 'account' && !plan.id ? ' · preview' : ''}
          </>
        }
        action={
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setWeeksAhead((w) => Math.max(0, w - 1))}
              disabled={weeksAhead === 0}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setWeeksAhead((w) => Math.min(MAX_WEEKS_AHEAD, w + 1))}
              disabled={weeksAhead === MAX_WEEKS_AHEAD}
            >
              Next week
            </Button>
          </div>
        }
      >
        <WeekTiles plan={plan} today={today} />

        {thisWeek && achievements ? (
          <p className="font-semibold">
            {streakText(achievements.week)}. {weekText(achievements.week)}.
          </p>
        ) : null}

        <p className="text-sm text-muted">
          {plan.phase === 'base'
            ? `Easy running only, to build the habit safely. Harder sessions start in week ${buildStartsInWeek}.`
            : 'Harder sessions are never on back-to-back days. Rest days are part of the plan and earn XP.'}
        </p>

        <ol aria-label={`Week ${plan.weekNumber} sessions`} className="flex flex-col gap-2">
          {plan.days.map((day) => (
            <DayCard
              key={day.day}
              day={day}
              isToday={day.date === today}
              warning={warningFor(day)}
            />
          ))}
        </ol>
      </Card>
    </div>
  )
}
