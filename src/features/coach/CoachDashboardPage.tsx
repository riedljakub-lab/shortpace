import { useEffect } from 'react'
import { Link } from 'react-router'
import { shortsStyle } from '../../config/cosmetics'
import type { CoachDesk, Trainee } from '../../data/coachDesk'
import { useData } from '../../data/dataContext'
import { useLoad } from '../../data/useLoad'
import { runnerOverview, type Attention, type RunnerOverview } from '../../domain/coachOverview'
import { formatShortDate } from '../../domain/dates'
import { formatKm } from '../../domain/pace'
import { Avatar } from '../../ui/Avatar'
import { CoachError, CoachLoading } from './CoachLoad'

/** Who needs you first, then everyone else. */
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
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Dashboard</h1>
      {failed ? <CoachError onRetry={reload} /> : !data ? <CoachLoading /> : null}
      {data && !cards.length ? (
        <div className="rounded-xl bg-surface p-6">
          <p className="text-lg font-semibold">Invite your first runner</p>
          <p>
            <Link
              to="/coach"
              className="font-semibold text-accent underline-offset-4 hover:underline"
            >
              Create an invitation
            </Link>{' '}
            and they will show up here.
          </p>
        </div>
      ) : null}
      {needy.length ? <Group title="Needs attention" cards={needy} /> : null}
      {cards.length && !needy.length ? (
        <p className="rounded-xl bg-surface p-4">Nobody needs your attention right now.</p>
      ) : null}
      {fine.length ? (
        <Group title={needy.length ? 'Everyone else' : 'Your runners'} cards={fine} />
      ) : null}
      {cards.length ? (
        <p className="text-sm text-muted">
          Based on logged runs only. Runs logged late can clear a warning. Not medical advice.
        </p>
      ) : null}
    </section>
  )
}

type Card = { trainee: Trainee; overview: RunnerOverview }

function Group({ title, cards }: { title: string; cards: Card[] }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-xl font-bold tracking-tight">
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
      to={`/coach/plan/${trainee.id}`}
      className="flex h-full flex-col gap-3 rounded-xl border border-line p-4 hover:bg-surface"
    >
      <span className="flex items-center gap-3">
        <Avatar
          look={trainee.look}
          inseamCm={20}
          shortsColor={shortsStyle(trainee.shorts).color}
          shortsPattern={shortsStyle(trainee.shorts).pattern}
          decorative
          className="h-20 w-auto shrink-0"
        />
        <span className="min-w-0">
          <span className="block truncate text-lg font-bold">{trainee.nickname}</span>{' '}
          <span className="block truncate text-muted">{trainee.realName}</span>{' '}
          <span className="block text-sm">
            This week: {thisWeek.done} of {thisWeek.planned} run days, {kmText(thisWeek.km)} km
          </span>
        </span>
      </span>
      {attention.length ? (
        <span className="flex flex-col gap-2">
          {attention.map((a) => (
            <span
              key={a.kind}
              className="rounded-lg border-l-4 border-highlight bg-warning-soft px-3 py-2 text-sm"
            >
              <strong>{TITLES[a.kind]}</strong> {reason(a)}
            </span>
          ))}
        </span>
      ) : null}
      <WeekBars weeks={weeks} />
    </Link>
  )
}

const TITLES = { missed: 'Missed sessions.', jump: 'Big jump.', tired: 'Tired.' } as const

function reason(a: Attention): string {
  switch (a.kind) {
    case 'missed':
      return `${a.missed} of ${a.planned} planned runs missing in the last 7 days.`
    case 'jump':
      return `${formatKm(a.km)} km on ${formatShortDate(a.date)}, ${a.overPct}% longer than the longest run in the 30 days before (${formatKm(a.longestKm)} km).`
    case 'tired':
      return `${a.runs.length} easy runs felt hard (${a.runs
        .map((r) => `${formatShortDate(r.date)}: ${r.effort}/10`)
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
                className="block w-full rounded-t bg-accent"
                style={{ height: top > 0 ? `${(w.km / top) * 100}%` : 0 }}
              />
            </span>
            <span className="w-full border-t border-control pt-1 text-muted">
              {label(i, w.monday)}
            </span>
          </span>
        ))}
      </span>
    </span>
  )
}
