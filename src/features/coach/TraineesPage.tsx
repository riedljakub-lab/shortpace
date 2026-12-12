import { useState } from 'react'
import { Link } from 'react-router'
import { DISTANCE_CLASSES, distanceClass, type DistanceClassId } from '../../config/distances'
import type { CoachDesk } from '../../data/coachDesk'
import { useData } from '../../data/dataContext'
import { useLoad } from '../../data/useLoad'
import { byPlanKept, runnerOverview } from '../../domain/coachOverview'
import { formatPace } from '../../domain/pace'
import { CARD, EmptyState, PageHead } from '../../ui/Card'
import { ChevronRightIcon, DistanceIcon, PeopleIcon } from '../../ui/icons'
import { Segmented } from '../../ui/Segmented'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { CoachError, CoachLoading } from './CoachLoad'

const ORDERS = [
  { id: 'attention', label: 'Needs attention' },
  { id: 'name', label: 'Name' },
] as const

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
  const [order, setOrder] = useState<(typeof ORDERS)[number]['id']>('attention')
  const shown = rows.filter((r) => !distance || r.profile.distanceClass === distance)
  // They come sorted by name, so that also decides between equals.
  if (order === 'attention') shown.sort(byPlanKept)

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

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span aria-hidden="true" className="text-sm text-muted">
              Sort by
            </span>
            <Segmented
              label="Sort by"
              name="sort-plans"
              options={ORDERS}
              value={order}
              onChange={setOrder}
            />
          </div>

          {shown.length ? (
            <ul aria-label="Your trainees" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map(({ trainee: t, profile, kept }) => {
                const pct = kept.planned ? Math.round((kept.done / kept.planned) * 100) : null
                return (
                  <li key={t.id} className="min-w-0">
                    <Link
                      to={`/coach/plan/${t.id}`}
                      aria-label={`${t.nickname}, open plan`}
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
            <p className="text-muted">Nobody has this goal yet.</p>
          )}
        </>
      ) : null}
    </section>
  )
}
