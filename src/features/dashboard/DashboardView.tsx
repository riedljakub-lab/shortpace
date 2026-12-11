import { useState, type ReactNode } from 'react'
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
  type Period,
  type RangeId,
} from '../../domain/range'
import { Segmented } from '../../ui/Segmented'
import { addDays, daysBetween, formatShortDate } from '../../domain/dates'
import { regressMessage, type Progression } from '../../domain/levels'
import type { Profile, Run } from '../../domain/types'
import { formatDuration, formatKm, formatPace, paceFromTime } from '../../domain/pace'
import { runLabel } from '../../config/runTypes'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { Notice } from '../../ui/Notice'
import { EmptyState, Eyebrow, HeroCard } from '../../ui/Card'
import { familyLine } from '../../domain/familyVoice'
import { Heatmap } from '../../ui/Heatmap'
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
const PACE_SHOWN = [
  { id: 'adjusted', label: 'Adjusted', name: 'Adjusted for climbing' },
  { id: 'run', label: 'As run', name: 'As run, not adjusted' },
] as const
const VOLUME_BY = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
] as const
const VOLUME_TITLE = { week: 'Weekly', month: 'Monthly', year: 'Yearly' } as const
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
  titleMenu,
  titleHidden = false,
  actions,
  subject,
}: {
  profile: Profile
  runs: readonly Run[]
  today: string
  progress: Progression | null
  title: string
  eyebrow?: string
  aside?: ReactNode
  /** Shown under the page head, e.g. notices. */
  children?: ReactNode
  /** Makes the title a runner switcher (coach view). */
  titleMenu?: ReactNode
  /** Below desktop width: the app bar and the tabs already say where you are. */
  titleHidden?: boolean
  /** Buttons at the right of the title (coach view). */
  actions?: ReactNode
  /** Whose numbers these are, named in the hero below desktop width. */
  subject?: string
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
  // Secondary choices inside a card; null follows the range.
  const [volumeBy, setVolumeBy] = useState<Period | null>(null)
  const volumeUnit = volumeBy ?? unit
  const [asRun, setAsRun] = useState(false)
  const weeks = kmByPeriod(runs, start, today, volumeUnit)
  const longest = longestByPeriod(profile, runs, start, today, unit)
  const kmInRange = inRange.reduce((sum, r) => sum + r.distanceKm, 0)
  const per = bucket === 'week' ? 'week' : bucket === 'month' ? 'month' : null
  const metRequirements = progress?.next?.requirements.filter((r) => r.met).length ?? 0
  const totalRequirements = progress?.next?.requirements.length ?? 1

  // Same length of time just before this range, so "was" compares like with like.
  const days = daysBetween(start, today) + 1
  // No runs before the range means nothing to compare with, not "was 0".
  const before =
    range === 'all' || firstRun === null || firstRun >= start
      ? null
      : runsInRange(runs, addDays(start, -days), addDays(start, -1))
  const kmBefore = before?.reduce((sum, r) => sum + r.distanceKm, 0) ?? null
  const longestKm = inRange.reduce((m, r) => Math.max(m, r.distanceKm), 0)
  const weeksInRange = Math.max(1, days / 7)
  const jump = [...longest].reverse().find((w) => w.bigJump)

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {/* Desktop: title left, range right. Below that the range is in the app bar; a coach keeps
          the runner's name (stuck to the top on phones), and your own page starts with the card. */}
      <div
        className={
          titleHidden
            ? 'flex flex-wrap items-end justify-between gap-x-6 gap-y-3 max-lg:sr-only'
            : 'flex items-center justify-between gap-x-6 gap-y-3 max-sm:sticky max-sm:top-0 max-sm:z-20 max-sm:-mx-4 max-sm:bg-canvas/90 max-sm:px-4 max-sm:py-2 max-sm:backdrop-blur lg:flex-wrap lg:items-end'
        }
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {eyebrow ? (
            <div className="max-lg:hidden">
              <Eyebrow>{eyebrow}</Eyebrow>
            </div>
          ) : null}
          <div className="flex min-w-0 items-center justify-between gap-3">
            <div className="relative flex min-w-0 items-center gap-1">
              <h1
                tabIndex={-1}
                className="min-w-0 truncate font-display text-2xl font-bold tracking-tight outline-none sm:text-4xl"
              >
                {title}
              </h1>
              {titleMenu}
            </div>
            {actions ? <div className="flex shrink-0 gap-2 lg:gap-3">{actions}</div> : null}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5 max-lg:hidden">
          <Segmented
            label="Time range"
            name="range"
            options={RANGES}
            value={range}
            onChange={setRange}
          />
          {firstRun !== null && firstRun > start ? (
            <p className="text-sm text-muted">
              {/* No level means a coach is looking, so these aren't "your" runs. */}
              {range === 'all'
                ? progress
                  ? 'Since your first run'
                  : 'Since the first run'
                : progress
                  ? 'Your runs start'
                  : 'Runs start'}{' '}
              {formatShortDate(firstRun)}
              {firstRun.slice(0, 4) === today.slice(0, 4) ? '' : ` ${firstRun.slice(0, 4)}`}.
            </p>
          ) : null}
        </div>
      </div>
      {aside}
      {children}

      <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
        <div className={progress ? 'min-w-0 lg:col-span-2' : 'min-w-0 lg:col-span-3'}>
          <HeroCard
            label={`Gap to goal pace (${formatPace(goal)} /km)`}
            eyebrow={
              <>
                {subject ? <span className="lg:hidden">{subject} · </span> : null}
                Gap to goal pace · {formatPace(goal)} /km
              </>
            }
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
            panelTone="deep"
            panel={
              <section aria-labelledby="ghost-title" className="flex flex-col gap-0.5">
                <h2 id="ghost-title">
                  <Eyebrow onHero>Record Ghost</Eyebrow>
                </h2>
                {ghost ? (
                  <>
                    <p className="font-display text-4xl font-extrabold tracking-tight text-highlight tabular-nums">
                      {formatDuration(ghost.yourSec)}
                    </p>
                    <p className="text-sm font-semibold">
                      {ghost.fromRuns
                        ? `${progress ? 'Your best' : 'Best'} ${ghost.distanceLabel}, estimated`
                        : `${ghost.distanceLabel} from the starting time`}
                    </p>
                    <p
                      className="text-sm text-on-hero-muted tabular-nums"
                      title={`When the Record Ghost finishes the ${ghost.distanceLabel}, you’d be at ${formatKm(ghost.yourKmAtGhostFinish)} km. Czech national record pace, ${ghostCategory(profile.sex)}${profile.sex === 'unspecified' ? ' (neutral default)' : ''}. Reference only.`}
                    >
                      {formatKm(ghost.behindKm)} km behind · record {formatDuration(ghost.ghostSec)}
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-on-hero-muted">Needs a run of 2 km or more.</p>
                )}
              </section>
            }
          >
            <Heatmap runs={runs} today={today} />
          </HeroCard>
        </div>

        {/* Level: the runner's own business, so not on the coach's view. */}
        {progress ? (
          <section
            aria-labelledby="level-title"
            className="flex items-center gap-4 rounded-xl border border-hairline bg-surface p-4 shadow-card lg:flex-col lg:items-start lg:p-5"
          >
            <RunnerAvatar
              runner={profile.look.runner}
              sex={profile.sex}
              level={progress.level}
              crop="tile"
              size={78}
              decorative
              className="lg:hidden"
            />
            <div className="flex w-full min-w-0 flex-col gap-1.5">
              <div className="flex items-center gap-3">
                <RunnerAvatar
                  runner={profile.look.runner}
                  sex={profile.sex}
                  level={progress.level}
                  crop="tile"
                  size={104}
                  decorative
                  className="max-lg:hidden"
                />
                <div className="min-w-0">
                  <h2 id="level-title" className="text-sm text-muted">
                    Level {progress.level}
                  </h2>
                  <p className="font-bold">
                    {progress.rung.name} · {formatKm(progress.rung.inseamCm)} cm
                  </p>
                </div>
              </div>
              {progress.next ? (
                <>
                  <p className="text-sm text-muted">
                    Next: {progress.next.rung.name} · {metRequirements} of {totalRequirements}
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
      </div>

      <dl aria-label="This range" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Kpi label="Runs" value={inRange.length} was={before ? String(before.length) : null} />
        <Kpi
          label="Distance"
          value={formatKm(Math.round(kmInRange * 10) / 10)}
          unit="km"
          was={kmBefore === null ? null : `${formatKm(Math.round(kmBefore))} km`}
        />
        <Kpi
          label="Per week"
          value={formatKm(Math.round((kmInRange / weeksInRange) * 10) / 10)}
          unit="km"
        />
        <Kpi
          label="Longest run"
          value={inRange.length ? formatKm(longestKm) : '–'}
          unit={inRange.length ? 'km' : undefined}
        />
      </dl>

      {jump ? (
        <Notice tone="warning">
          <strong>
            Big jump {jump.month ? 'in' : 'in the week of'} {jump.label}:
          </strong>{' '}
          {jump.longestKm === null ? '' : `${formatKm(jump.longestKm)} km`}
          {jump.limitKm === null ? '' : ` against a limit of ${formatKm(jump.limitKm)} km`}.{' '}
          {progress ? (
            <Link to="/plan" className="font-semibold underline underline-offset-4">
              See your plan
            </Link>
          ) : null}
        </Notice>
      ) : null}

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
        <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
          <ChartCard
            id="pace"
            title="Pace vs goal"
            description={`${per ? `Average per ${per}` : 'Each dot is a run'} · up is faster.${asRun ? '' : trendNote}`}
            controls={
              trendNote ? (
                <Segmented
                  size="sm"
                  label="Pace shown"
                  name="pace-shown"
                  options={PACE_SHOWN}
                  value={asRun ? 'run' : 'adjusted'}
                  onChange={(id) => setAsRun(id === 'run')}
                />
              ) : undefined
            }
            table={{
              columns: [
                per === 'week' ? 'Week of' : per === 'month' ? 'Month' : 'Date',
                per ? 'Runs' : 'Session',
                'Pace',
                ...(trendNote ? ['Adjusted'] : []),
                'vs goal',
              ],
              rows: points.map((p) => [
                per ? p.label : formatShortDate(p.date),
                per ? p.runs : runLabel(p),
                `${formatPace(p.paceSec)} /km`,
                ...(trendNote ? [`${formatPace(p.effortPaceSec)} /km`] : []),
                signedSec(p.gapSec),
              ]),
            }}
          >
            <PaceChart
              data={points}
              goal={goal}
              colors={colors}
              asRun={trendNote ? asRun : false}
            />
          </ChartCard>

          <ChartCard
            id="gap"
            title="Gap to goal, trend"
            description={`5-run average · up is closer.${trendNote}`}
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
            title="Where you’re missing: by session"
            description={`Per km vs goal · Zone 2 and Long are slower on purpose.${typeNote}`}
            table={{
              columns: ['Session', 'Runs', 'vs goal (per km)'],
              rows: byType.map((t) => [t.label, t.runs, signedSec(t.avgGapSec)]),
            }}
          >
            <TypeGapChart data={byType} colors={colors} />
          </ChartCard>

          {byKm.length ? (
            <ChartCard
              id="by-km"
              title="Where you’re missing: by kilometre"
              description="Runs with km splits · not adjusted for climbing."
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
                Add km splits under “More details” when you log a run to see where you fade.
              </p>
            </section>
          )}

          <ChartCard
            id="weekly"
            title={`${VOLUME_TITLE[volumeUnit]} km`}
            description={
              volumeUnit === 'week'
                ? 'Monday to Sunday.'
                : volumeUnit === 'month'
                  ? 'Calendar months.'
                  : 'Calendar years.'
            }
            controls={
              <Segmented
                size="sm"
                label="Km per"
                name="km-per"
                options={VOLUME_BY}
                value={volumeUnit}
                onChange={setVolumeBy}
              />
            }
            table={{
              columns: [
                volumeUnit === 'week' ? 'Week of' : volumeUnit === 'month' ? 'Month' : 'Year',
                'Km',
              ],
              rows: weeks.map((w) => [w.label, formatKm(w.km)]),
            }}
          >
            <WeeklyKmChart data={weeks} colors={colors} />
          </ChartCard>

          <ChartCard
            id="longest"
            title="Longest run vs the spike limit"
            description="Over 10% longer than your previous 30 days is a big jump."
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

/** One number for the range, with the same length of time just before it in grey. */
function Kpi({
  label,
  value,
  unit,
  was,
}: {
  label: string
  value: ReactNode
  unit?: string
  /** null: nothing to compare with (All time), so no baseline is shown. */
  was?: string | null
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-hairline bg-surface px-4 py-3 shadow-card">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-display text-2xl font-bold tracking-tight tabular-nums">
        {value}
        {unit ? (
          <span className="ml-0.5 font-sans text-sm font-semibold tracking-normal text-muted">
            {unit}
          </span>
        ) : null}
      </dd>
      {was ? <dd className="text-xs text-muted tabular-nums">was {was}</dd> : null}
    </div>
  )
}
