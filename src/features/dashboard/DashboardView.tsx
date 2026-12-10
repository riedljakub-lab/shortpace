import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ghostCategory } from '../../config/records'
import {
  bucketPacePoints,
  comparablePace,
  gapByKm,
  gapByType,
  gapSummary,
  ghostGap,
  kmByPeriod,
  longestByPeriod,
  pacePoints,
  rangeChange,
  REGRESS_REASON_TEXT,
  regressReasons,
} from '../../domain/dashboard'
import {
  bucketFor,
  parseRange,
  RANGES,
  rangeStart,
  runsInRange,
  type RangeId,
} from '../../domain/range'
import { Segmented } from '../../ui/Segmented'
import { formatShortDate } from '../../domain/dates'
import { regressMessage, type Progression } from '../../domain/levels'
import type { Profile, Run } from '../../domain/types'
import { formatDuration, formatKm, formatPace, paceFromTime } from '../../domain/pace'
import { runTypeLabel } from '../../config/runTypes'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { Notice } from '../../ui/Notice'
import { EmptyState, HeroCard, PageHead } from '../../ui/Card'
import { familyLine } from '../../domain/familyVoice'
import { ChartCard, Legend, LegendItem } from './ChartCard'
import {
  GapTrendChart,
  KmGapChart,
  LongestChart,
  PaceChart,
  TypeGapChart,
  WeeklyKmChart,
} from './charts'
import { CHART_COLORS } from './chartTheme'
import { signedSec } from './format'

const ADJUSTED = ' Adjusted for climbing.'
const plainPace = (r: Run) => Math.round(paceFromTime(r.durationSec, r.distanceKm))

/**
 * A runner's dashboard: pace against goal and the charts behind it. The runner sees it as their
 * start page; their coach sees the same view, without level and shorts (`progress` is null),
 * because XP and coins are on the consent screen's "won't see" list.
 */
export function DashboardView({
  profile,
  runs,
  today,
  progress,
  title,
  eyebrow,
  aside,
  children,
}: {
  profile: Profile
  runs: readonly Run[]
  today: string
  progress: Progression | null
  title: string
  /** Defaults to the goal pace. */
  eyebrow?: string
  aside?: ReactNode
  /** Shown under the page head, e.g. notices. */
  children?: ReactNode
}) {
  const colors = CHART_COLORS
  const goal = profile.goalPaceSecPerKm
  // The range lives in the address (?range=1y), so refresh, Back and shared links keep it.
  const [params, setParams] = useSearchParams()
  const range = parseRange(params.get('range'))
  const setRange = (id: RangeId) =>
    setParams(
      (p) => {
        p.set('range', id)
        return p
      },
      { replace: true },
    )
  const start = rangeStart(range, today, runs)
  const bucket = bucketFor(start, today)
  const unit = bucket === 'month' ? 'month' : 'week'
  const inRange = runsInRange(runs, start, today)
  const firstRun = runs.reduce<string | null>(
    (a, r) => (a === null || r.date < a ? r.date : a),
    null,
  )

  const ghost = ghostGap(profile, runs, today, start)
  // Climbing is judged on all your runs, so a short range doesn't change how a run counts.
  const paceOf = comparablePace(profile, runs, today)
  const gap = gapSummary(inRange, goal, paceOf)
  const change = rangeChange(inRange, goal, paceOf)
  const points = bucketPacePoints(
    pacePoints(runs, goal, Infinity, paceOf).filter((p) => p.date >= start && p.date <= today),
    bucket,
  )
  const byType = gapByType(inRange, goal, paceOf)
  const isAdjusted = (r: Run) => Math.round(paceOf(r)) !== plainPace(r)
  const trendNote = inRange.some(isAdjusted) ? ADJUSTED : ''
  const typeNote = trendNote
  const byKm = gapByKm(inRange, goal)
  const weeks = kmByPeriod(runs, start, today, unit)
  const longest = longestByPeriod(profile, runs, start, today, unit)
  const kmInRange = inRange.reduce((sum, r) => sum + r.distanceKm, 0)
  const per = bucket === 'week' ? 'week' : bucket === 'month' ? 'month' : null
  const metRequirements = progress?.next?.requirements.filter((r) => r.met).length ?? 0
  const totalRequirements = progress?.next?.requirements.length ?? 1

  return (
    <div className="flex flex-col gap-6">
      <PageHead
        eyebrow={eyebrow ?? `Goal pace ${formatPace(goal)} /km`}
        title={title}
        aside={aside}
        stats={[
          progress
            ? { label: 'Level', value: progress.level }
            : { label: 'Goal', value: formatPace(goal), unit: '/km' },
          { label: 'Runs', value: inRange.length },
          { label: 'Distance', value: formatKm(Math.round(kmInRange * 10) / 10), unit: 'km' },
        ]}
      />
      {children}

      <div className="flex flex-col gap-1.5">
        <Segmented
          label="Time range"
          name="range"
          options={RANGES}
          value={range}
          onChange={setRange}
          wrapAt={4}
        />
        {firstRun !== null && firstRun > start ? (
          <p className="text-sm text-muted">
            {range === 'all' ? 'Since your first run' : 'Your runs start'}{' '}
            {formatShortDate(firstRun)}
            {firstRun.slice(0, 4) === today.slice(0, 4) ? '' : ` ${firstRun.slice(0, 4)}`}.
          </p>
        ) : null}
      </div>

      <HeroCard
        label={`Gap to goal pace (${formatPace(goal)} /km)`}
        eyebrow="Gap to goal pace"
        value={gap ? Math.max(0, gap.currentSec) : '–'}
        unit={gap ? (gap.currentSec <= 0 ? 's/km · On goal pace' : 's/km slower') : undefined}
        meta={
          gap ? (
            <span>
              Average of the last {Math.min(5, inRange.length)}{' '}
              {inRange.length === 1 ? 'run' : 'runs'}
              {typeNote ? ', adjusted for climbing' : ''}.{' '}
              {change === null ? (
                'Log another run to see how it moves.'
              ) : (
                <strong className="font-semibold text-on-hero">
                  {change.changeSec < 0
                    ? `${Math.abs(change.changeSec)} s/km closer than at the start of this range.`
                    : change.changeSec > 0
                      ? `${change.changeSec} s/km further than at the start of this range.`
                      : 'Same as at the start of this range.'}
                </strong>
              )}
            </span>
          ) : (
            <span>
              {runs.length > 0
                ? 'No runs in this range.'
                : progress
                  ? 'Log a run to see your gap to goal pace.'
                  : 'No runs yet.'}
            </span>
          )
        }
      />

      <div className="grid gap-6 md:grid-cols-2">
        {/* Level: the runner's own business, so not on the coach's view. */}
        {progress ? (
          <section
            aria-labelledby="level-title"
            className="flex items-center gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card"
          >
            <RunnerAvatar
              runner={profile.look.runner}
              sex={profile.sex}
              level={progress.level}
              size={64}
              decorative
            />
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id="level-title" className="text-sm text-muted">
                Level {progress.level}
              </h2>
              <p className="font-bold">
                {progress.rung.name} · {formatKm(progress.rung.inseamCm)} cm
              </p>
              {progress.next ? (
                <>
                  <p className="text-sm text-muted">
                    Next: {progress.next.rung.name}. {metRequirements} of {totalRequirements} done.
                  </p>
                  <div
                    role="progressbar"
                    aria-label="Progress to next level"
                    aria-valuemin={0}
                    aria-valuemax={totalRequirements}
                    aria-valuenow={metRequirements}
                    className="h-1.5 overflow-hidden rounded-full bg-line"
                  >
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${(metRequirements / totalRequirements) * 100}%` }}
                    />
                  </div>
                  <Link
                    to="/home"
                    className="text-sm font-semibold text-accent underline-offset-4 hover:underline"
                  >
                    What’s missing
                  </Link>
                </>
              ) : (
                <p className="text-sm">Top of the ladder.</p>
              )}
            </div>
          </section>
        ) : null}

        {/* Record Ghost */}
        <section
          aria-labelledby="ghost-title"
          className="flex flex-col gap-1 rounded-xl border border-hairline bg-surface p-5 shadow-card"
        >
          <h2 id="ghost-title" className="text-sm text-muted">
            Record Ghost
          </h2>
          {ghost ? (
            <>
              <p className="text-2xl font-bold">{formatKm(ghost.behindKm)} km behind</p>
              <p className="text-sm text-muted">
                When the Record Ghost finishes the {ghost.distanceLabel} in{' '}
                {formatDuration(ghost.ghostSec)}, you’d be at {formatKm(ghost.yourKmAtGhostFinish)}{' '}
                km (your estimate: {formatDuration(ghost.yourSec)}).
              </p>
              <p className="text-xs text-muted">
                Czech national record pace, {ghostCategory(profile.sex)}
                {profile.sex === 'unspecified' ? ' (neutral default)' : ''}. Reference only.
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">
              Log a run of 2 km or more to see how far behind the ghost you’d be.
            </p>
          )}
        </section>
      </div>

      {progress?.regress ? (
        <section aria-labelledby="regress-title" className="flex flex-col gap-2">
          <h2 id="regress-title" className="text-xl font-bold tracking-tight">
            Why your shorts grew back
          </h2>
          <Notice tone="warning">{regressMessage(progress.regress)}</Notice>
          <ul className="flex flex-col gap-2">
            {regressReasons(runs, today).map((reason) => (
              <li key={reason} className="rounded-lg bg-surface p-3 text-sm">
                <strong>Likely reason: </strong>
                {REGRESS_REASON_TEXT[reason]}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {runs.length > 0 && inRange.length === 0 ? (
        <EmptyState
          title="No runs in this range"
          action={
            progress ? (
              <Link
                to="/log"
                className="font-semibold text-accent underline-offset-4 hover:underline"
              >
                Log a run
              </Link>
            ) : undefined
          }
        >
          {progress
            ? `${familyLine(profile.look.runner, 'emptyRange', today)} Pick a longer range to see older runs.`
            : 'Pick a longer range to see older runs.'}
        </EmptyState>
      ) : inRange.length < 2 ? (
        <Notice>
          Log at least 2 runs to see your charts. Every run you add makes them more useful.
        </Notice>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard
            id="pace"
            title="Pace vs goal"
            description={`${per ? `Each dot is the average of a ${per}’s runs.` : 'Each dot is a run.'} Up is faster.${trendNote}`}
            table={{
              columns: [
                per === 'week' ? 'Week of' : per === 'month' ? 'Month' : 'Date',
                per ? 'Runs' : 'Type',
                'Pace',
                ...(trendNote ? ['Adjusted'] : []),
                'vs goal',
              ],
              rows: points.map((p) => [
                per ? p.label : formatShortDate(p.date),
                per ? p.runs : runTypeLabel(p.type),
                `${formatPace(p.paceSec)} /km`,
                ...(trendNote ? [`${formatPace(p.effortPaceSec)} /km`] : []),
                signedSec(p.gapSec),
              ]),
            }}
          >
            <PaceChart data={points} goal={goal} colors={colors} />
          </ChartCard>

          <ChartCard
            id="gap"
            title="Gap to goal, trend"
            description={`Average of 5 runs at a time, so easy and hard days balance out. Up is closer to goal.${trendNote}`}
            table={{
              columns: [
                per === 'week' ? 'Week of' : per === 'month' ? 'Month' : 'Date',
                per ? `This ${per}` : 'This run',
                '5-run average',
              ],
              rows: points.map((p) => [
                per ? p.label : formatShortDate(p.date),
                signedSec(p.gapSec),
                signedSec(p.rollingGapSec),
              ]),
            }}
          >
            <GapTrendChart data={points} colors={colors} />
          </ChartCard>

          <ChartCard
            id="by-type"
            title="Where you’re missing: by run type"
            description={`Seconds per km vs goal. Easy and long runs are meant to be slower than goal pace.${typeNote}`}
            table={{
              columns: ['Type', 'Runs', 'vs goal (per km)'],
              rows: byType.map((t) => [t.label, t.runs, signedSec(t.avgGapSec)]),
            }}
          >
            <TypeGapChart data={byType} colors={colors} />
          </ChartCard>

          {byKm.length ? (
            <ChartCard
              id="by-km"
              title="Where you’re missing: by kilometre"
              description="From runs with km splits, not adjusted for climbing. Shows where in a run you fade (or finish strong)."
              table={{
                columns: ['Km', 'Runs', 'vs goal (per km)'],
                rows: byKm.map((k) => [k.label, k.runs, signedSec(k.avgGapSec)]),
              }}
            >
              <KmGapChart data={byKm} colors={colors} />
            </ChartCard>
          ) : (
            <section className="flex flex-col gap-2 rounded-lg border border-hairline bg-paper p-4">
              <h2 className="font-bold tracking-tight">Where you’re missing: by kilometre</h2>
              <p className="text-sm text-muted">
                Add km splits under “More details” when you log a run, and this chart shows where in
                the run you fade or finish strong.
              </p>
            </section>
          )}

          <ChartCard
            id="weekly"
            title={unit === 'week' ? 'Weekly km' : 'Monthly km'}
            description={unit === 'week' ? 'Monday to Sunday.' : 'Calendar months.'}
            table={{
              columns: [unit === 'week' ? 'Week of' : 'Month', 'Km'],
              rows: weeks.map((w) => [w.label, formatKm(w.km)]),
            }}
          >
            <WeeklyKmChart data={weeks} colors={colors} />
          </ChartCard>

          <ChartCard
            id="longest"
            title="Longest run vs the spike limit"
            description={`${unit === 'month' ? 'Longest run each month, against the limit at its start. ' : ''}Runs more than 10% longer than your longest of the previous 30 days are a common injury cause.`}
            legend={
              <Legend>
                <LegendItem color={colors.series1} kind="block">
                  Longest run
                </LegendItem>
                <LegendItem color={colors.reference} kind="dashed">
                  Spike limit (+10%)
                </LegendItem>
                <LegendItem color={colors.alert} kind="block">
                  Big jump
                </LegendItem>
              </Legend>
            }
            table={{
              columns: [unit === 'week' ? 'Week of' : 'Month', 'Longest', 'Limit', 'Big jump'],
              rows: longest.map((w) => [
                w.label,
                w.longestKm === null ? '–' : `${formatKm(w.longestKm)} km`,
                w.limitKm === null ? 'fresh start' : `${formatKm(w.limitKm)} km`,
                w.bigJump ? 'Yes' : 'No',
              ]),
            }}
          >
            <LongestChart data={longest} colors={colors} />
          </ChartCard>
        </div>
      )}
    </div>
  )
}
