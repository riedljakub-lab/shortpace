import { Link } from 'react-router'
import { useData } from '../../data/dataContext'
import type { CoachDesk } from '../../data/coachDesk'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { EmptyState, PageHead } from '../../ui/Card'
import { PeopleIcon } from '../../ui/icons'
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
      <PageHead
        eyebrow="Coach"
        title={title}
        stats={data?.length ? [{ label: 'Runners', value: data.length }] : undefined}
      />
      {failed ? <CoachError onRetry={reload} /> : !data ? <CoachLoading /> : null}
      {data && !data.length ? (
        <EmptyState title="No trainees yet" icon={<PeopleIcon width={28} height={28} />}>
          <p>Create a code below and send it to your first runner.</p>
        </EmptyState>
      ) : null}
      {data?.length ? (
        <ul aria-label="Your trainees" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((t) => (
            <li key={t.id} className="min-w-0">
              <Link
                to={`/coach/plan/${t.id}`}
                className="flex items-center gap-4 rounded-xl border border-hairline bg-surface p-4 shadow-card transition-colors hover:border-accent"
              >
                <RunnerAvatar runner={t.look.runner} level={1} crop="square" size={48} decorative />
                <span className="min-w-0">
                  <span className="block truncate text-lg font-semibold">{t.nickname}</span>{' '}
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
