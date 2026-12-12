import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ghostCategory } from '../../config/records'
import {
  bucketPacePoints,
  comparablePace,
  gapByType,
  sessionMix,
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
} from '../../domain/range'
import { Segmented } from '../../ui/Segmented'
import { addDays, daysBetween, formatShortDate } from '../../domain/dates'
import { regressMessage, type Progression } from '../../domain/levels'
import type { Profile, Run } from '../../domain/types'
import { formatDuration, formatKm, formatPace, paceFromTime } from '../../domain/pace'
import { labelName, labelOf, parseLabels, runLabel } from '../../config/runTypes'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { Notice } from '../../ui/Notice'
import { EmptyState, Eyebrow, HeroCard } from '../../ui/Card'
import { familyLine } from '../../domain/familyVoice'
import { Heatmap } from '../../ui/Heatmap'
import { heatmapWeeks } from '../../domain/heatmap'
import { ChartCard, Legend, LegendItem } from './ChartCard'
import { SessionMix } from './SessionMix'
import { SessionRuns } from './SessionRuns'
import { SquadHeads } from './SquadHeads'
import { UpcomingRaces } from './UpcomingRaces'
import type { UpcomingRace } from '../../domain/races'
import type { SquadHead } from '../../data/inviteDesk'
import { TrendLine } from '../../ui/charts'
import { GapTrendChart, LongestChart, PaceChart, TypeGapChart, WeeklyKmChart } from './charts'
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
/** '2026-10-22' → '22 Oct': short enough for a phone's chart. */
const shortDay = (date: string) => formatShortDate(date).split(' ').slice(1).join(' ')

export function DashboardView({
  profile,
  runs,
  today,
  progress,
  title,
  eyebrow,
  aside,
  children,
  head,
  planned,
  races,
  squad,
}: {
  profile: Profile
  runs: readonly Run[]
  today: string
  progress: Progression | null
  /** Needed unless `head` has it. */
  title?: string
  eyebrow?: string
  aside?: ReactNode
  /** Shown under the page head, e.g. notices. */
  children?: ReactNode
  /** Top of the hero: whose dashboard it is (coach view). Brings its own heading. */
  head?: ReactNode
  /** Days the stored plan had a run on, so the heatmap can show what was missed. */
  planned?: ReadonlySet<string>
  /** Races still ahead in the plan, soonest first. */
  races?: readonly UpcomingRace[]
  /** Your coach and teammates (your own dashboard, with a coach). */
  squad?: readonly SquadHead[]
}) {
  const colors = CHART_COLORS
  const goal = profile.goalPaceSecPerKm
  // The range lives in the address (?range=1y), so refresh, Back and shared links keep it.
  const [params] = useSearchParams()
  const range = parseRange(params.get('range'))
  // So do the sessions (?session=zone2,race): numbers and charts then count only those runs.
  const picked = parseLabels(params.get('session'))
  const only = picked.length > 0
  const counted = only ? runs.filter((r) => picked.includes(labelOf(r))) : runs
  const names = picked.map(labelName).join(', ')
  const start = rangeStart(range, today, runs)
  const bucket = bucketFor(start, today)
  const unit = bucket === 'month' ? 'month' : 'week'
  const inRange = runsInRange(counted, start, today)
  const firstRun = counted.reduce<string | null>(
    (a, r) => (a === null || r.date < a ? r.date : a),
    null,
  )

  const ghost = ghostGap(profile, runs, today, start)
  // Climbing is judged on all your runs, so a short range doesn't change how a run counts.
  const paceOf = comparablePace(profile, runs, today)
  // The hero follows the range: the average over every run in it.
  const gap = inRange.length
    ? Math.round(inRange.reduce((sum, r) => sum + paceOf(r) - goal, 0) / inRange.length)
    : null
  const rangeName = `${RANGES.find((r) => r.id === range)?.name.toLowerCase() ?? ''}${only ? ` · ${names}` : ''}`
  const since =
    firstRun !== null && firstRun > start
      ? ` · since ${formatShortDate(firstRun)}${firstRun.slice(0, 4) === today.slice(0, 4) ? '' : ` ${firstRun.slice(0, 4)}`}`
      : ''
  const noRuns = `No ${picked.length === 1 ? `${names} ` : only ? 'picked ' : ''}runs in this range`
  const change = rangeChange(inRange, goal, paceOf)
  const rawPoints = pacePoints(counted, goal, Infinity, paceOf).filter(
    (p) => p.date >= start && p.date <= today,
  )
  const points = bucketPacePoints(rawPoints, bucket)
  const byType = gapByType(inRange, goal, paceOf)
  const mix = sessionMix(inRange)
  // The hero's line: run by run, or week by week once there are many runs, so it stays readable.
  const heroPer = rawPoints.length > 14
  const heroPoints = heroPer ? bucketPacePoints(rawPoints, 'week') : rawPoints
  const isAdjusted = (r: Run) => Math.round(paceOf(r)) !== plainPace(r)
  const trendNote = inRange.some(isAdjusted) ? ADJUSTED : ''
  const typeNote = trendNote
  // Secondary choices inside a card; null follows the range.
  const [volumeBy, setVolumeBy] = useState<Period | null>(null)
  const volumeUnit = volumeBy ?? unit
  const [asRun, setAsRun] = useState(false)
  const weeks = kmByPeriod(counted, start, today, volumeUnit)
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
      : runsInRange(counted, addDays(start, -days), addDays(start, -1))
  const kmBefore = before?.reduce((sum, r) => sum + r.distanceKm, 0) ?? null
  const longestKm = inRange.reduce((m, r) => Math.max(m, r.distanceKm), 0)
  const weeksInRange = Math.max(1, days / 7)
  const jump = [...longest].reverse().find((w) => w.bigJump)

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {/* Desktop: the title. The range is in the app bar on every size. */}
      {head ? null : (
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 max-lg:sr-only">
          <div className="flex min-w-0 flex-col gap-1.5">
            {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
            <h1
              tabIndex={-1}
              className="font-display text-4xl font-bold tracking-tight wrap-anywhere outline-none"
            >
              {title}
            </h1>
          </div>
        </div>
      )}
      {aside}
      {children}

      <div className="grid gap-4 lg:grid-cols-12 lg:gap-6">
        {/* Both cards end at the same line, whichever is taller. */}
        <div className="grid min-w-0 lg:col-span-7">
          <HeroCard
            head={head}
            label={`Gap to goal pace (${formatPace(goal)} /km)`}
            eyebrow={
              <>
                Gap to goal pace · {formatPace(goal)} /km · {rangeName}
              </>
            }
            value={gap === null ? '–' : Math.max(0, gap)}
            unit={gap === null ? undefined : gap <= 0 ? 's/km · On goal pace' : 's/km slower'}
            meta={
              gap !== null ? (
                <span>
                  Average of {inRange.length} {inRange.length === 1 ? 'run' : 'runs'}
                  {since}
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
                    ? `${noRuns}.`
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
            {heroPoints.length > 1 ? (
              <TrendLine
                label={`Gap to goal pace, 5-run average: ${heroPoints
                  .map(
                    (p) =>
                      `${heroPer ? `week of ${shortDay(p.date)}` : shortDay(p.date)} ${signedSec(p.rollingGapSec)}`,
                  )
                  .join(', ')}`}
                values={heroPoints.map((p) => p.rollingGapSec)}
                plan={heroPoints.map(() => 0)}
                planAll
                labels={heroPoints.map((p) => shortDay(p.date))}
                today={heroPoints.length - 1}
                now={false}
                format={(v) => signedSec(v)}
                doneLabel="Gap, 5-run average"
                planLabel="Goal pace"
                height={190}
              />
            ) : null}
          </HeroCard>
        </div>
        <div className="min-w-0 lg:col-span-5">
          <Heatmap
            weeks={heatmapWeeks(counted, today, only ? undefined : planned)}
            today={today}
            subtitle={`Last 12 weeks${only ? ` · only ${names}` : ''}`}
            below={races?.length ? <UpcomingRaces races={races} /> : null}
            footer={squad?.length ? <SquadHeads squad={squad} /> : null}
          />
        </div>

        {/* Level: the runner's own business, so not on the coach's view. */}
        {progress ? (
          <section
            aria-labelledby="level-title"
            className="flex items-center gap-4 rounded-xl border border-hairline bg-surface p-4 shadow-card lg:col-span-12 lg:p-5"
          >
            <RunnerAvatar
              runner={profile.look.runner}
              sex={profile.sex}
              level={progress.level}
              crop="tile"
              size={78}
              decorative
            />
            <div className="flex w-full min-w-0 flex-col gap-1.5">
              <div className="flex items-center gap-3">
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

      {only && inRange.length ? (
        <SessionRuns
          title={picked.length === 1 ? `${names} runs` : 'Picked runs'}
          icons={picked.length > 1}
          runs={inRange}
          today={today}
        />
      ) : null}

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
          title={noRuns}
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
          {only
            ? 'The charts need at least 2 of these runs. Pick a longer range to see more.'
            : 'Log at least 2 runs to see your charts. Every run you add makes them more useful.'}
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

          {/* Nothing to compare with only one of them. */}
          {picked.length === 1 ? null : (
            <>
              <ChartCard
                id="sessions"
                title="What you ran: by session"
                description="Share of your runs in this range, with their km."
                table={{
                  columns: ['Session', 'Runs', 'Share', 'Km'],
                  rows: mix.map((m) => [
                    m.name,
                    m.runs,
                    `${Math.round((m.runs / Math.max(1, inRange.length)) * 100)} %`,
                    formatKm(m.km),
                  ]),
                }}
              >
                <SessionMix data={mix} />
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
            </>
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
            description={`${only ? 'All sessions · over' : 'Over'} 10% longer than your previous 30 days is a big jump.`}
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
