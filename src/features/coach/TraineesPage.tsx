import { Link } from 'react-router'
import { useData } from '../../data/dataContext'
import type { CoachDesk } from '../../data/coachDesk'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { EmptyState, PageHead } from '../../ui/Card'
import { PeopleIcon } from '../../ui/icons'
import { CoachError, CoachLoading } from './CoachLoad'
import { useLoad } from '../../data/useLoad'

/** The start of the coach's Plan tab: pick whose plan to open. Invitations live on the Dashboard. */
export function TraineesPage() {
  const { source } = useData()
  const desk = source.coach as CoachDesk // CoachOnly guards these screens
  const { data, failed, reload } = useLoad('trainees', () => desk.trainees())
  return (
    <section className="flex flex-col gap-6">
      <div className="max-lg:sr-only">
        <PageHead
          eyebrow="Coach"
          title="Whose plan?"
          stats={data?.length ? [{ label: 'Runners', value: data.length }] : undefined}
        />
      </div>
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
        <ul aria-label="Your trainees" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((t) => (
            <li key={t.id} className="min-w-0">
              <Link
                to={`/coach/plan/${t.id}`}
                className="flex items-center gap-4 rounded-xl border border-hairline bg-surface p-4 shadow-card transition-colors hover:border-accent"
              >
                <RunnerAvatar
                  runner={t.look.runner}
                  sex={t.sex}
                  level={1}
                  crop="square"
                  size={44}
                  decorative
                />
                <span className="min-w-0">
                  <span className="block truncate text-lg font-semibold">{t.nickname}</span>{' '}
                  <span className="block truncate text-muted">{t.realName}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
