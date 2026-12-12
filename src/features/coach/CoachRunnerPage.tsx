import { Link, useParams } from 'react-router'
import type { CoachDesk } from '../../data/coachDesk'
import { useData } from '../../data/dataContext'
import { useLoad } from '../../data/useLoad'
import { todayIso } from '../../domain/dates'
import { plannedRunDays } from '../../domain/dayState'
import { upcomingRaces } from '../../domain/races'
import { distanceClass } from '../../config/distances'
import { DashboardView } from '../dashboard/DashboardView'
import { CoachError, CoachLoading } from './CoachLoad'
import { TraineeHead } from './TraineeHead'

const LINK = 'font-semibold text-accent underline-offset-4 hover:underline'

/**
 * One trainee's dashboard, as they see it themselves, minus level and shorts (XP and coins are
 * not shared with a coach). Default export: the router loads it with the chart library.
 */
export default function CoachRunnerPage() {
  const { traineeId = '' } = useParams()
  const { source } = useData()
  const desk = source.coach as CoachDesk // CoachOnly guards these screens
  const { data, failed, reload } = useLoad(`runner:${traineeId}`, () => desk.plan(traineeId))

  if (failed) return <CoachError onRetry={reload} />
  if (data === undefined) return <CoachLoading />
  if (data === null) {
    return (
      <section className="flex flex-col gap-3">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Not your trainee
        </h1>
        <p>You don’t coach this runner (any more), so there is nothing to show.</p>
        <p>
          <Link to="/coach" className={LINK}>
            All runners
          </Link>
        </p>
      </section>
    )
  }

  const { trainee } = data
  return (
    <DashboardView
      profile={data.profile}
      runs={data.runs}
      today={todayIso()}
      progress={null}
      head={
        <TraineeHead trainee={trainee} distance={distanceClass(data.profile.distanceClass).label} />
      }
      planned={plannedRunDays(data.weeks, data.profile.classChosenOn)}
      races={upcomingRaces(data.weeks, todayIso())}
    />
  )
}
