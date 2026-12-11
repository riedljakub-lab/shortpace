import { useEffect } from 'react'
import { effortOf5 } from '../../config/runTypes'
import { Link } from 'react-router'
import type { CoachDesk, Trainee } from '../../data/coachDesk'
import { useData } from '../../data/dataContext'
import { useLoad } from '../../data/useLoad'
import {
  runnerOverview,
  squadWeek,
  type Attention,
  type RunnerOverview,
} from '../../domain/coachOverview'
import { addDays, formatDateRange, formatShortDate, mondayOf, todayIso } from '../../domain/dates'
import { formatKm } from '../../domain/pace'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { Badge } from '../../ui/Badge'
import { EmptyState, Eyebrow, HeroBar, HeroCard, PageHead } from '../../ui/Card'
import { ProgressRing } from '../../ui/charts'
import { CheckIcon, PeopleIcon } from '../../ui/icons'
import { Notice } from '../../ui/Notice'
import { CoachError, CoachLoading } from './CoachLoad'
import { InviteRunner } from './InviteRunner'

/** The coach's start page: who needs you first, then everyone else, then invitations. */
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

  const cards = data?.map((d) => ({ trainee: d.trainee, overview: runnerOverview(d) })) ?? []
  const needy = cards.filter((c) => c.overview.attention.length > 0)
  const fine = cards.filter((c) => c.overview.attention.length === 0)
  const squad = squadWeek(cards.map((c) => c.overview))
  const today = todayIso()
  const monday = mondayOf(today)
  return (
    <section className="flex flex-col gap-6">
      <div className="max-lg:sr-only">
        <PageHead
          eyebrow={`This week · ${formatDateRange(monday, addDays(monday, 6))}`}
          title="Dashboard"
          stats={
            cards.length
              ? [
                  { label: 'Runners', value: cards.length },
                  { label: 'Run days', value: `${squad.done}/${squad.planned}` },
                  { label: 'Need you', value: squad.needYou },
                ]
              : undefined
          }
        />
      </div>
      {failed ? <CoachError onRetry={reload} /> : !data ? <CoachLoading /> : null}
      {data && !cards.length ? (
        <EmptyState title="Invite your first runner" icon={<PeopleIcon width={28} height={28} />}>
          <p>Create an invitation below. Runners show up here once they accept.</p>
        </EmptyState>
      ) : null}
      {cards.length ? (
        <HeroCard
          label="Your squad this week"
          eyebrow={
            <>
              <span className="lg:hidden">{formatDateRange(monday, addDays(monday, 6))} · </span>
              Squad · km this week
            </>
          }
          value={formatKm(squad.km)}
          unit="km"
          meta={
            <>
              {squad.planned ? (
                <HeroBar
                  value={squad.done}
                  goal={squad.planned}
                  label={`${squad.done} of ${squad.planned} planned run days done`}
                />
              ) : null}
              <span>
                <strong className="font-semibold text-on-hero">
                  {squad.done} of {squad.planned} run days
                </strong>{' '}
                so far
              </span>
            </>
          }
          panel={
            <>
              <Eyebrow onHero>Needs you</Eyebrow>
              <p className="mt-0.5 font-display text-2xl font-bold tabular-nums">
                {squad.needYou}{' '}
                <span className="font-sans text-sm font-semibold text-on-hero-muted">
                  of {cards.length} {cards.length === 1 ? 'runner' : 'runners'}
                </span>
              </p>
            </>
          }
        />
      ) : null}
      {needy.length ? <Group title="Needs attention" cards={needy} /> : null}
      {cards.length && !needy.length ? (
        <Notice>Nobody needs your attention right now.</Notice>
      ) : null}
      {fine.length ? (
        <Group title={needy.length ? 'Everyone else' : 'Your runners'} cards={fine} />
      ) : null}
      {cards.length ? (
        <p className="text-sm text-muted">
          Based on logged runs only. Runs logged late can clear a warning. Not medical advice.
        </p>
      ) : null}
      {/* After the squad, so the page has one loading state. */}
      {source.invites && data ? <InviteRunner desk={source.invites} /> : null}
    </section>
  )
}

type Card = { trainee: Trainee; overview: RunnerOverview }

function Group({ title, cards }: { title: string; cards: Card[] }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">
        {title} <span className="font-normal text-muted">({cards.length})</span>
      </h2>
      <ul aria-label={title} className="grid gap-3 lg:grid-cols-2">
        {cards.map((c) => (
          <li key={c.trainee.id} className="min-w-0">
            <RunnerCard {...c} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function RunnerCard({ trainee, overview }: Card) {
  const { thisWeek, weeks, attention } = overview
  return (
    <Link
      to={`/coach/runner/${trainee.id}`}
      className="flex h-full flex-col gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card transition-colors hover:border-accent"
    >
      <span className="flex items-center gap-3">
        <RunnerAvatar
          runner={trainee.look.runner}
          sex={trainee.sex}
          level={1}
          crop="square"
          size={44}
          decorative
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold">{trainee.nickname}</span>{' '}
          <span className="block truncate text-sm text-muted">{trainee.realName}</span>{' '}
          <span className="block text-sm">
            This week: {thisWeek.done} of {thisWeek.planned} run days, {kmText(thisWeek.km)} km
          </span>
        </span>
        <ProgressRing
          value={thisWeek.planned ? thisWeek.done / thisWeek.planned : 0}
          text={`${thisWeek.done}/${thisWeek.planned}`}
          label={`${thisWeek.done} of ${thisWeek.planned} run days`}
          tone={attention.length ? 'highlight' : 'accent'}
        />
      </span>
      {attention.length ? (
        <span className="flex flex-col gap-2">
          {attention.map((a) => (
            <span key={a.kind} className="flex flex-col items-start gap-1 text-sm">
              <Badge tone="highlight" dot>
                {TITLES[a.kind]}
              </Badge>{' '}
              <span>{reason(a)}</span>
            </span>
          ))}
        </span>
      ) : (
        <span>
          <Badge tone="success" icon={<CheckIcon width={14} height={14} strokeWidth={2.5} />}>
            On track
          </Badge>
        </span>
      )}
      <WeekBars weeks={weeks} />
    </Link>
  )
}

const TITLES = { missed: 'Missed sessions', jump: 'Big jump', tired: 'Tired' } as const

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

/** Whole numbers from 10 km on: the bars are for a glance. */
const kmText = (km: number) =>
  km >= 10 ? String(Math.round(km)) : String(Math.round(km * 10) / 10)
const dayMonth = (iso: string) => formatShortDate(iso).split(' ').slice(1).join(' ')

/** Each runner against their own best week: this shows a trend, not who runs more. */
function WeekBars({ weeks }: { weeks: RunnerOverview['weeks'] }) {
  const top = Math.max(...weeks.map((w) => w.km))
  const label = (i: number, monday: string) =>
    i === weeks.length - 1 ? 'This week' : dayMonth(monday)
  return (
    <span className="mt-auto block">
      <span className="sr-only">
        Km per week: {weeks.map((w, i) => `${label(i, w.monday)} ${kmText(w.km)} km`).join(', ')}.
      </span>
      <span aria-hidden="true" className="grid grid-cols-4 gap-2 text-center text-xs">
        {weeks.map((w, i) => (
          <span
            key={w.monday}
            title={`${label(i, w.monday)}: ${kmText(w.km)} km`}
            className="flex min-w-0 flex-col items-center"
          >
            <span className="font-semibold whitespace-nowrap tabular-nums">{kmText(w.km)} km</span>
            <span className="flex h-12 w-6 items-end">
              <span
                data-bar
                className={`block w-full rounded-t-sm ${i === weeks.length - 1 ? 'bg-chart-hard' : 'bg-chart-long'}`}
                style={{ height: top > 0 ? `${(w.km / top) * 100}%` : 0 }}
              />
            </span>
            <span className="w-full border-t border-line pt-1 text-muted">
              {label(i, w.monday)}
            </span>
          </span>
        ))}
      </span>
    </span>
  )
}
