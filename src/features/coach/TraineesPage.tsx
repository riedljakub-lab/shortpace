import { Link } from 'react-router'
import { shortsStyle } from '../../config/cosmetics'
import { useData } from '../../data/dataContext'
import type { CoachDesk } from '../../data/coachDesk'
import { Avatar } from '../../ui/Avatar'
import { CoachError, CoachLoading } from './CoachLoad'
import { InviteRunner } from './InviteRunner'
import { useLoad } from '../../data/useLoad'

/** The list of people you coach. Also the start of the Plan tab, where you pick someone. */
export function TraineesPage({ title = 'Trainees' }: { title?: string }) {
  const { source } = useData()
  const desk = source.coach as CoachDesk // CoachOnly guards these screens
  const { data, failed, reload } = useLoad('trainees', () => desk.trainees())
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      {failed ? <CoachError onRetry={reload} /> : !data ? <CoachLoading /> : null}
      {data && !data.length ? (
        <div className="rounded-xl bg-surface p-6">
          <p className="text-lg font-semibold">No trainees yet</p>
          <p className="text-muted">Create a code below and send it to your first runner.</p>
        </div>
      ) : null}
      {data?.length ? (
        <ul aria-label="Your trainees" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((t) => (
            <li key={t.id} className="min-w-0">
              <Link
                to={`/coach/plan/${t.id}`}
                className="flex items-center gap-4 rounded-xl border border-line p-4 hover:bg-surface"
              >
                <Avatar
                  look={t.look}
                  inseamCm={20}
                  shortsColor={shortsStyle(t.shorts).color}
                  shortsPattern={shortsStyle(t.shorts).pattern}
                  decorative
                  className="h-24 w-auto shrink-0"
                />
                <span className="min-w-0">
                  <span className="block truncate text-lg font-bold">{t.nickname}</span>{' '}
                  <span className="block truncate text-muted">{t.realName}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {source.invites && title === 'Trainees' ? <InviteRunner desk={source.invites} /> : null}
    </section>
  )
}
