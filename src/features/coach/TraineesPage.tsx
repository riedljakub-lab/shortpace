import { useState } from 'react'
import { Link } from 'react-router'
import { DISTANCE_CLASSES, distanceClass, type DistanceClassId } from '../../config/distances'
import type { CoachDesk } from '../../data/coachDesk'
import { useData } from '../../data/dataContext'
import { useLoad } from '../../data/useLoad'
import { runnerOverview } from '../../domain/coachOverview'
import { formatPace } from '../../domain/pace'
import { CARD, EmptyState, PageHead } from '../../ui/Card'
import { SelectField } from '../../ui/form'
import { ChevronRightIcon, PeopleIcon } from '../../ui/icons'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { CoachError, CoachLoading } from './CoachLoad'

const CHIP =
  'min-h-9 rounded-full border border-control px-3.5 text-sm font-semibold hover:bg-accent-soft aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent'

/**
 * The start of the coach's Plan tab: everyone's goal and how well they kept the plan, filtered by
 * distance and by person, then a tap opens their plan. Invitations live on the Dashboard.
 */
export function TraineesPage() {
  const { source } = useData()
  const desk = source.coach as CoachDesk // CoachOnly guards these screens
  const { data, failed, reload } = useLoad('squad-plans', () => desk.overview())
  const [distance, setDistance] = useState<DistanceClassId | ''>('')
  // Empty: everyone. Otherwise only the runners picked.
  const [people, setPeople] = useState<string[]>([])
  const rows = (data ?? []).map((d) => ({ ...d, kept: runnerOverview(d).kept }))
  const shown = rows.filter(
    (r) =>
      (!distance || r.profile.distanceClass === distance) &&
      (!people.length || people.includes(r.trainee.id)),
  )
  const toggle = (id: string) =>
    setPeople((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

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
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <SelectField
              id="plan-distance"
              label="Distance"
              value={distance}
              onChange={(e) => setDistance(e.target.value as DistanceClassId | '')}
            >
              <option value="">All distances</option>
              {DISTANCE_CLASSES.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </SelectField>
            <fieldset className="flex min-w-0 flex-col gap-1">
              <legend className="mb-1 text-sm font-semibold">Runners</legend>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={!people.length}
                  onClick={() => setPeople([])}
                  className={CHIP}
                >
                  Everyone
                </button>
                {rows.map((r) => (
                  <button
                    key={r.trainee.id}
                    type="button"
                    aria-pressed={people.includes(r.trainee.id)}
                    onClick={() => toggle(r.trainee.id)}
                    className={CHIP}
                  >
                    {r.trainee.nickname}
                  </button>
                ))}
              </div>
            </fieldset>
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
            <p className="text-muted">Nobody matches. Try another distance or more runners.</p>
          )}
        </>
      ) : null}
    </section>
  )
}
