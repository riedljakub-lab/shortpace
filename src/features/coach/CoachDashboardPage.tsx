import { useEffect, useState } from 'react'
import { useChat } from '../../chat/chatContext'
import { runLabel } from '../../config/runTypes'
import type { CoachDesk, RunnerData } from '../../data/coachDesk'
import { useData } from '../../data/dataContext'
import { useLoad } from '../../data/useLoad'
import { runnerOverview, squadWeek, type RunnerOverview } from '../../domain/coachOverview'
import {
  addDays,
  daysBetween,
  formatDateRange,
  formatShortDate,
  isoWeek,
  mondayOf,
  todayIso,
} from '../../domain/dates'
import { plannedRunDays } from '../../domain/dayState'
import { squadHeatmap } from '../../domain/heatmap'
import { formatKm } from '../../domain/pace'
import { Card, EmptyState, Eyebrow, HeroBar, HeroCard } from '../../ui/Card'
import { DayBars, TrendLine } from '../../ui/charts'
import { Heatmap } from '../../ui/Heatmap'
import { ChartIcon, ChevronLeftIcon, ChevronRightIcon, PeopleIcon } from '../../ui/icons'
import { Notice } from '../../ui/Notice'
import { SquadHeads } from '../dashboard/SquadHeads'
import { CoachError, CoachLoading } from './CoachLoad'
import { InviteRunner } from './InviteRunner'
import { TraineeCard } from './TraineeCard'
import { runnerPath } from './useChosenRunner'

/** The design's coach dashboard: the squad's week, then who needs you, then everyone else. */
export function CoachDashboardPage() {
  const { source } = useData()
  const desk = source.coach as CoachDesk // CoachOnly guards these screens
  const { data, failed, reload } = useLoad('dashboard', () => desk.overview())
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [reload])

  return (
    <section className="flex flex-col gap-6">
      {failed ? <CoachError onRetry={reload} /> : !data ? <CoachLoading /> : null}
      {/* With runners the page head has the heading. */}
      {data?.length ? null : (
        <h1 tabIndex={-1} className="sr-only">
          Your squad this week
        </h1>
      )}
      {data && !data.length ? (
        <EmptyState title="Invite your first runner" icon={<PeopleIcon width={28} height={28} />}>
          <p>Create an invitation below. Runners show up here once they accept.</p>
        </EmptyState>
      ) : null}
      {data?.length ? <Squad data={data} /> : null}
      {/* After the squad, so the page has one loading state. */}
      {source.invites && data ? <InviteRunner desk={source.invites} /> : null}
      {data?.length ? (
        <p className="text-sm text-muted">
          Based on logged runs only. Runs logged late can clear a warning. Not medical advice.
        </p>
      ) : null}
    </section>
  )
}

const WEEK_BUTTON =
  'flex size-10 items-center justify-center rounded-full border border-hero-line bg-hero-raised text-on-hero hover:bg-hero disabled:opacity-35'

type Row = RunnerData & { overview: RunnerOverview }

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** How many weeks back the hero can go: the plan and runs loaded reach that far. */
export const WEEKS_BACK = 10

function Squad({ data }: { data: RunnerData[] }) {
  const { chats } = useChat()
  const realToday = todayIso()
  const [back, setBack] = useState(0)
  // A past week is looked at from its Sunday, so all of it counts as done.
  const monday = addDays(mondayOf(realToday), -7 * back)
  const today = back ? addDays(monday, 6) : realToday
  const todayIndex = daysBetween(monday, today)
  // The cards are about now; the hero and the bars about the week picked.
  const rows: Row[] = data.map((d) => ({ ...d, overview: runnerOverview(d) }))
  const needy = rows.filter((r) => r.overview.attention.length > 0)
  const fine = rows.filter((r) => r.overview.attention.length === 0)
  const picked = back
    ? data.map((d) => runnerOverview({ ...d, today }))
    : rows.map((r) => r.overview)
  const squad = squadWeek(picked, today)
  const week = squad.days.slice(7)
  const longest = rows.reduce<{ name: string; km: number; date: string; type: string } | null>(
    (best, r) => {
      const run = picked[rows.indexOf(r)]?.longest
      if (!run || (best && best.km >= run.km)) return best
      return { name: r.trainee.nickname, km: run.km, date: run.date, type: runLabel(run) }
    },
    null,
  )
  const cards = (list: Row[]) => (title: string) => (
    <div className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">
        {title} <span className="font-normal text-muted">({list.length})</span>
      </h2>
      <ul aria-label={title} className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {list.map((r) => (
          <li key={r.trainee.id} className="min-w-0">
            <TraineeCard
              trainee={r.trainee}
              profile={r.profile}
              overview={r.overview}
              chat={runnerPath('messages', r.trainee.id, chats)}
            />
          </li>
        ))}
      </ul>
    </div>
  )

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-12 lg:gap-6">
        <div className="min-w-0 lg:col-span-7">
          <HeroCard
            label="Squad km this week"
            head={
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Eyebrow onHero>
                    Week {isoWeek(monday)} · {formatDateRange(monday, addDays(monday, 6))}
                  </Eyebrow>
                  <h1
                    tabIndex={-1}
                    className="mt-1 font-display text-2xl font-bold tracking-tight outline-none sm:text-3xl"
                  >
                    {back === 0
                      ? 'Your squad this week'
                      : back === 1
                        ? 'Your squad last week'
                        : `Your squad ${back} weeks ago`}
                  </h1>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    aria-label="Previous week"
                    disabled={back >= WEEKS_BACK}
                    onClick={() => setBack(back + 1)}
                    className={WEEK_BUTTON}
                  >
                    <ChevronLeftIcon width={18} height={18} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next week"
                    disabled={back === 0}
                    onClick={() => setBack(back - 1)}
                    className={WEEK_BUTTON}
                  >
                    <ChevronRightIcon width={18} height={18} />
                  </button>
                </div>
              </div>
            }
            eyebrow="Squad · km"
            value={formatKm(squad.km)}
            unit="km"
            meta={
              squad.plannedKm > 0 ? (
                <>
                  <HeroBar value={squad.km} goal={squad.plannedKm} label="Km against plan" />
                  <span>
                    {squad.km >= squad.plannedKm
                      ? 'Plan reached'
                      : `${formatKm(Math.round((squad.plannedKm - squad.km) * 10) / 10)} km to plan`}
                  </span>
                </>
              ) : undefined
            }
            panel={
              <>
                <Eyebrow onHero>Longest run</Eyebrow>
                {longest ? (
                  <>
                    <p className="mt-0.5 font-bold">
                      {longest.name} · {formatKm(longest.km)} km
                    </p>
                    <p className="text-sm text-on-hero-muted">
                      {formatShortDate(longest.date)} · {longest.type}
                    </p>
                  </>
                ) : (
                  <p className="mt-0.5 text-sm text-on-hero-muted">No runs yet this week.</p>
                )}
              </>
            }
          >
            <dl
              aria-label="The squad’s week in numbers"
              className="mb-5 grid grid-cols-3 divide-x divide-hero-line rounded-lg border border-hero-line bg-hero-raised"
            >
              {[
                { label: 'Runs done', value: `${squad.done}/${squad.planned}`, unit: '' },
                {
                  label: 'On plan',
                  value: squad.onPlanPct ?? '–',
                  unit: squad.onPlanPct === null ? '' : '%',
                },
                {
                  label: 'Avg effort',
                  value: squad.avgEffort ?? '–',
                  unit: squad.avgEffort === null ? '' : '/5',
                },
              ].map((st) => (
                <div key={st.label} className="flex min-w-0 flex-col gap-0.5 px-3 py-2.5 sm:px-4">
                  <dt className="truncate text-xs text-on-hero-muted">{st.label}</dt>
                  <dd className="font-display text-xl font-bold tabular-nums sm:text-2xl">
                    {st.value}
                    {st.unit ? (
                      <span className="ml-0.5 text-sm font-semibold text-on-hero-muted">
                        {st.unit}
                      </span>
                    ) : null}
                  </dd>
                </div>
              ))}
            </dl>
            {/* Activities, not km: how many runs the squad logged each day against the plan. */}
            <TrendLine
              label={`Squad runs per day, logged of planned: ${week
                .map((d, i) =>
                  i <= todayIndex
                    ? `${WEEKDAY_SHORT[i]} ${d.runs} of ${d.dueRuns}`
                    : `${WEEKDAY_SHORT[i]} ${d.dueRuns} planned`,
                )
                .join(', ')}`}
              values={week.map((d, i) => (i <= todayIndex ? d.runs : null))}
              plan={week.map((d) => d.dueRuns)}
              planAll
              labels={WEEKDAY_SHORT}
              today={todayIndex}
              now={back === 0}
              height={200}
            />
          </HeroCard>
        </div>
        <div className="min-w-0 lg:col-span-5">
          <Heatmap
            weeks={squadHeatmap(
              rows.map((r) => ({
                runs: r.runs,
                planned: plannedRunDays(r.weeks, r.profile.classChosenOn),
              })),
              realToday,
            )}
            icons={false}
            missedLabel="Under half ran"
            today={realToday}
            subtitle="Whole squad · last 12 weeks"
            footer={
              <SquadHeads
                title="Squad"
                squad={rows.map(({ trainee: t }) => ({
                  nickname: t.nickname,
                  look: t.look,
                  sex: t.sex,
                  coach: false,
                  to: runnerPath('dashboard', t.id, chats),
                }))}
                moreTo="/coach/plan"
              />
            }
          />
        </div>
      </div>

      {needy.length ? (
        cards(needy)('Needs attention')
      ) : (
        <Notice>Nobody needs your attention right now.</Notice>
      )}
      {fine.length ? cards(fine)(needy.length ? 'Everyone else' : 'Your runners') : null}

      <Card
        title="Km by session"
        subtitle="Whole squad · 14 days"
        icon={<ChartIcon width={20} height={20} />}
      >
        <DayBars
          label="Squad km per day, 14 days"
          height={170}
          days={squad.days.map((d, i) => ({
            ...d,
            label: (WEEKDAY_SHORT[i % 7] as string).charAt(0),
            full: formatShortDate(d.date),
            today: d.date === realToday,
            ahead: d.date > today,
          }))}
        />
      </Card>
    </>
  )
}
