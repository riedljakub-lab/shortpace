import { Link, useParams } from 'react-router'
import { useChat } from '../../chat/chatContext'
import type { CoachDesk } from '../../data/coachDesk'
import { useData } from '../../data/dataContext'
import { useLoad } from '../../data/useLoad'
import { todayIso } from '../../domain/dates'
import { buttonClass } from '../../ui/buttonClass'
import { MessageIcon, PlanIcon } from '../../ui/icons'
import { DashboardView } from '../dashboard/DashboardView'
import { CoachError, CoachLoading } from './CoachLoad'
import { RunnerSwitch } from './RunnerSwitch'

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
  const { chats } = useChat()
  const chatId = chats?.find((c) => c.iAmCoach && c.active && c.otherId === traineeId)?.id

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
      title={trainee.nickname}
      titleMenu={<RunnerSwitch />}
      eyebrow={trainee.realName}
      subject={trainee.realName}
      actions={
        <>
          <Link
            to={`/coach/plan/${trainee.id}`}
            className={`${buttonClass('primary')} max-lg:size-11 max-lg:rounded-full max-lg:px-0`}
            title="Their plan"
          >
            <PlanIcon width={18} height={18} />
            <span className="max-lg:sr-only">Their plan</span>
          </Link>
          <Link
            to={chatId ? `/coach/messages/${chatId}` : '/coach/messages'}
            className={`${buttonClass('secondary')} max-lg:size-11 max-lg:rounded-full max-lg:px-0`}
            title="Message"
          >
            <MessageIcon width={18} height={18} />
            <span className="max-lg:sr-only">Message</span>
          </Link>
        </>
      }
    />
  )
}
