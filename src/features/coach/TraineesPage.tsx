import { useState } from 'react'
import { Link } from 'react-router'
import { DISTANCE_CLASSES, distanceClass, type DistanceClassId } from '../../config/distances'
import type { CoachDesk } from '../../data/coachDesk'
import { useData } from '../../data/dataContext'
import { useLoad } from '../../data/useLoad'
import { byPlanKept, runnerOverview } from '../../domain/coachOverview'
import { initialOf, initialsOf, startsWith } from '../../domain/findRunner'
import { formatPace } from '../../domain/pace'
import { CARD, EmptyState, PageHead } from '../../ui/Card'
import { ChevronRightIcon, DistanceIcon, PeopleIcon, SearchIcon } from '../../ui/icons'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { CoachError, CoachLoading } from './CoachLoad'
import { runnerPath } from './useChosenRunner'

/** With a big squad the letters help; a small one fits on the screen anyway. */
const LETTERS_FROM = 20

const CHIP =
  'inline-flex min-h-10 items-center gap-2 rounded-full border border-control px-3.5 text-sm font-semibold hover:bg-accent-soft aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent'

/**
 * The start of the coach's Plan tab: everyone's goal and how well they kept the plan, filtered by
 * distance and by person, then a tap opens their plan. Invitations live on the Dashboard.
 */
export function TraineesPage() {
  const { source } = useData()
  const desk = source.coach as CoachDesk // CoachOnly guards these screens
  const { data, failed, reload } = useLoad('squad-plans', () => desk.overview())
  const [distance, setDistance] = useState<DistanceClassId | ''>('')
  const rows = (data ?? []).map((d) => ({ ...d, kept: runnerOverview(d).kept }))
  const [worstFirst, setWorstFirst] = useState(true)
  const [query, setQuery] = useState('')
  const [letter, setLetter] = useState('')
  const letters = rows.length >= LETTERS_FROM ? initialsOf(rows.map((r) => r.trainee.nickname)) : []
  const shown = rows.filter(
    (r) =>
      (!distance || r.profile.distanceClass === distance) &&
      (!letters.includes(letter) || initialOf(r.trainee.nickname) === letter) &&
      startsWith(query, r.trainee.nickname, r.trainee.realName),
  )
  // They come sorted by name, so that also decides between equals.
  if (worstFirst) shown.sort(byPlanKept)

  return (
    <section className="flex flex-col gap-6">
      <PageHead
        eyebrow="Squad"
        title="Plans"
        stats={data?.length ? [{ label: 'Runners', value: data.length }] : undefined}
      />
      {failed ? <CoachError onRetry={reload} /> : !data ? <CoachLoading /> : null}
      {data && !data.length ? (
        <EmptyState title="No trainees yet" icon={<PeopleIcon width={28} height={28} />}>
          <p>
            <Link
              to="/coach"
              className="font-semibold text-accent underline-offset-4 hover:underline"
            >
              Invite your first runner
            </Link>{' '}
            on the Dashboard.
          </p>
        </EmptyState>
      ) : null}
      {data?.length ? (
        <>
          {/* Goals as icons: a ring that fills up with the distance. Each shows how many runners. */}
          <div role="group" aria-label="Goal" className="flex flex-wrap gap-2">
            {[{ id: '' as const, label: 'All goals', km: 0 }, ...DISTANCE_CLASSES].map((d) => {
              const count = d.id
                ? rows.filter((r) => r.profile.distanceClass === d.id).length
                : rows.length
              return (
                <button
                  key={d.id || 'all'}
                  type="button"
                  aria-pressed={distance === d.id}
                  aria-label={`${d.label}, ${count} ${count === 1 ? 'runner' : 'runners'}`}
                  onClick={() => setDistance(d.id)}
                  className={CHIP}
                >
                  {d.id ? <DistanceIcon km={d.km} width={18} height={18} /> : null}
                  {d.label}
                  <span className="font-normal opacity-70 tabular-nums">{count}</span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="relative min-w-56 flex-1 sm:max-w-sm">
                <span className="sr-only">Find a runner</span>
                <SearchIcon
                  width={18}
                  height={18}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setLetter('')
                  }}
                  placeholder="Find a runner"
                  autoComplete="off"
                  className="min-h-11 w-full rounded-full border border-control bg-paper pr-4 pl-10 text-base placeholder:text-muted hover:border-ink"
                />
              </label>
              {/* The same look as Week / Month / Year on the dashboard. Off: by name. */}
              <div className="flex items-center gap-2 text-sm text-muted">
                <span aria-hidden="true">Sort by</span>
                <span className="rounded-full bg-heat-0 p-0.5">
                  <button
                    type="button"
                    aria-pressed={worstFirst}
                    aria-label="Sort by needs attention"
                    onClick={() => setWorstFirst(!worstFirst)}
                    className="relative min-h-8 rounded-full px-4 text-xs font-semibold text-muted transition-colors after:absolute after:-inset-1.5 hover:text-ink aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-card aria-pressed:ring-1 aria-pressed:ring-hairline"
                  >
                    Needs attention
                  </button>
                </span>
              </div>
            </div>
            {letters.length ? (
              // One row: on a phone it scrolls sideways under your thumb.
              <div
                role="group"
                aria-label="First letter"
                className="-mx-4 flex gap-1 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-1"
              >
                {letters.map((l) => (
                  <button
                    key={l}
                    type="button"
                    aria-pressed={letter === l}
                    onClick={() => {
                      setLetter(letter === l ? '' : l)
                      setQuery('')
                    }}
                    className="flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-accent transition-colors hover:bg-accent-soft aria-pressed:bg-accent aria-pressed:text-on-accent"
                  >
                    {l}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {shown.length ? (
            <ul aria-label="Your trainees" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map(({ trainee: t, profile, kept }) => {
                const pct = kept.planned ? Math.round((kept.done / kept.planned) * 100) : null
                return (
                  <li key={t.id} className="min-w-0">
                    <Link
                      to={runnerPath('dashboard', t.id, null)}
                      aria-label={`${t.nickname}, open dashboard`}
                      className={`${CARD} flex h-full flex-col gap-4 p-5 transition-shadow hover:shadow-hero`}
                    >
                      <span className="flex items-center gap-3">
                        <RunnerAvatar
                          runner={t.look.runner}
                          sex={t.sex}
                          level={1}
                          crop="square"
                          size={44}
                          decorative
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-lg font-semibold">{t.nickname}</span>
                          <span className="block truncate text-sm text-muted">{t.realName}</span>
                        </span>
                        <ChevronRightIcon width={18} height={18} className="shrink-0 text-muted" />
                      </span>
                      <span className="grid grid-cols-2 gap-3 text-sm">
                        <span>
                          <span className="block text-muted">Goal</span>
                          <span className="font-semibold">
                            {distanceClass(profile.distanceClass).label} ·{' '}
                            {formatPace(profile.goalPaceSecPerKm)} /km
                          </span>
                        </span>
                        <span>
                          <span className="block text-muted">Plan kept · 4 weeks</span>
                          <span className="font-semibold tabular-nums">
                            {pct === null ? '–' : `${pct} %`}
                            <span className="font-normal text-muted">
                              {' '}
                              ({kept.done} of {kept.planned})
                            </span>
                          </span>
                        </span>
                      </span>
                      <span
                        role="progressbar"
                        aria-label={`${t.nickname}: plan kept`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={pct ?? 0}
                        className="block h-2 overflow-hidden rounded-full bg-line"
                      >
                        <span
                          className={`block h-full rounded-full ${pct !== null && pct < 50 ? 'bg-highlight' : 'bg-accent'}`}
                          style={{ width: `${pct ?? 0}%` }}
                        />
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-muted">
              {query.trim() || letter ? 'No runner found.' : 'Nobody has this goal yet.'}
            </p>
          )}
        </>
      ) : null}
    </section>
  )
}
