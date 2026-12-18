import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useChat } from '../../chat/chatContext'
import { effortOf5, runLabel } from '../../config/runTypes'
import type { CoachDesk, SessionEdit } from '../../data/coachDesk'
import { useData } from '../../data/dataContext'
import { historyFrom, weekPlanFor } from '../../data/ledger'
import { useLoad } from '../../data/useLoad'
import { addDays, formatShortDate, mondayOf, todayIso } from '../../domain/dates'
import { dayState, RUN_SESSIONS } from '../../domain/dayState'
import { longestRecentKm, usualDistances } from '../../domain/history'
import { monthName, weeksOfMonth } from '../../domain/month'
import { formatDuration, formatKm } from '../../domain/pace'
import { upcomingRaces } from '../../domain/races'
import { addMonths } from '../../domain/range'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { ChevronRightIcon } from '../../ui/icons'
import { Notice } from '../../ui/Notice'
import { SessionRow } from '../../ui/SessionRow'
import { END_WARNING } from '../invite/code'
import { minutesText } from '../log/runDraft'
import { hrText } from '../../domain/template'
import { sessionTag } from '../plan/sessionText'
import { UpcomingRaces } from '../dashboard/UpcomingRaces'
import { CoachError, CoachLoading } from './CoachLoad'
import { MonthGrid, type MonthDay } from './MonthGrid'
import { SessionEditor } from './SessionEditor'

/** How many months the coach can leaf ahead, this one included. */
const MONTHS_AHEAD = 12

/** Another trainee is another page: no open editor or message may carry over. */
export function TraineePlanPage() {
  const { traineeId = '' } = useParams()
  return <TraineePlan key={traineeId} traineeId={traineeId} />
}

function TraineePlan({ traineeId }: { traineeId: string }) {
  const { source } = useData()
  const desk = source.coach as CoachDesk // CoachOnly guards these screens
  const { data, failed, reload } = useLoad(traineeId, () => desk.plan(traineeId))
  // Without it (a server hiccup) the day is still edited by hand.
  const library = useLoad('templates', () => desk.templates())
  const { refresh } = useChat()
  const navigate = useNavigate()
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const today = todayIso()
  const [picked, setPicked] = useState(today)
  const [month, setMonth] = useState(() => `${today.slice(0, 7)}-01`)
  const [editing, setEditing] = useState<string | null>(null)
  const [message, setMessage] = useState<{ tone: 'info' | 'warning'; text: string } | null>(null)
  const busy = useRef(false)

  const back = (
    <Link to="/coach" className="font-semibold text-accent underline-offset-4 hover:underline">
      All runners
    </Link>
  )
  if (failed) return <CoachError onRetry={reload} />
  if (data === undefined) return <CoachLoading />
  if (data === null) {
    return (
      <section className="flex flex-col gap-3">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Not your trainee
        </h1>
        <p>You don’t coach this runner (any more), so there is nothing to show.</p>
        <p>{back}</p>
      </section>
    )
  }

  const { profile, runs, weeks } = data
  // A future week is built on the fitness they have now, not on an empty month before it.
  const longest = longestRecentKm({ profile, runs, onDate: today })
  const usual = usualDistances(runs, today)
  const planOf = (weekOf: string) =>
    weekPlanFor(weeks, { profile, weekOf, longestRecentKm: longest })
  const thisMonday = mondayOf(today)

  const monthDays: MonthDay[] = weeksOfMonth(month).flatMap((monday) => {
    // Past weeks only as they were stored: a plan made up afterwards would not be what they saw.
    const week = monday < thisMonday ? weeks.find((w) => w.startDate === monday) : planOf(monday)
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i)
      const day = week?.days.find((d) => d.date === date) ?? null
      const ran = runs.filter((r) => r.date === date)
      const planned =
        !!day && !day.free && date > profile.classChosenOn && RUN_SESSIONS.has(day.session.kind)
      return {
        date,
        plan: day,
        runs: ran,
        state: dayState(date, { ran: ran.length > 0, planned, today }),
      }
    })
  })
  const races = upcomingRaces(weeks, today)
  // The day picked and every day after it to the end of the month shown.
  const monthEnd = addDays(addMonths(month, 1), -1)
  const following = monthDays.filter((d) => d.date >= picked && d.date <= monthEnd)
  const [first, rest] = [following.slice(0, 3), following.slice(3)]
  const limits = {
    first: `${historyFrom(today).slice(0, 7)}-01`,
    last: addMonths(`${today.slice(0, 7)}-01`, MONTHS_AHEAD - 1),
  }

  /** The stored week's id. A week that was only a preview is stored first, on the first save. */
  async function weekIdFor(date: string): Promise<string | null> {
    const week = planOf(mondayOf(date))
    if (week.id) return week.id
    if (!(await desk.prepareWeek(traineeId, week))) return null
    const fresh = await desk.plan(traineeId)
    return fresh?.weeks.find((w) => w.startDate === week.startDate)?.id ?? null
  }
  async function saveOn(date: string, session: SessionEdit | null) {
    const id = await weekIdFor(date).catch(() => null)
    if (!id) return false
    return session ? desk.saveSession(id, date, session) : desk.removeSession(id, date)
  }

  async function endCoaching(nickname: string) {
    const invites = source.invites
    if (!invites || busy.current || !window.confirm(END_WARNING.coach(nickname))) return
    busy.current = true
    const id = await invites.coachingWith(traineeId).catch(() => undefined)
    // null = already over, the runner was faster.
    const ok = id === null || (id !== undefined && (await invites.end(id).catch(() => false)))
    busy.current = false
    if (!mounted.current) return
    if (ok) {
      void refresh()
      void navigate('/coach', { replace: true })
    } else {
      setMessage({
        tone: 'warning',
        text: 'We couldn’t end it. Nothing changed; please try again.',
      })
    }
  }

  /** After every change: close the editor and show what the database now says. */
  async function change(action: Promise<boolean>, done: string) {
    const ok = await action
    if (ok) {
      setEditing(null)
      setMessage({ tone: 'info', text: done })
      reload()
    }
    return ok
  }

  const day = ({ date, plan, runs: logged, state }: MonthDay) => {
    const session = plan && !plan.free ? plan.session : null
    const when = formatShortDate(date)
    return (
      <article
        key={date}
        aria-label={when}
        className="flex flex-col gap-2 lg:flex-1 lg:[&>div:first-child]:flex-1"
      >
        {plan ? (
          <SessionRow
            today={date === today}
            past={date < today}
            tag={sessionTag(plan.session)}
            date={date}
            title={plan.session.title}
            km={session?.targetKm === undefined ? undefined : formatKm(session.targetKm)}
            time={session?.targetMin === undefined ? undefined : minutesText(session.targetMin)}
            note={plan.session.detail}
            hr={session ? hrText(session) : undefined}
            climb={session?.upM === undefined ? undefined : `${session.upM} m`}
            coach={plan.editedByCoach ? 'Set by coach' : null}
            badges={
              state === 'done' ? (
                <Badge tone="success">Done</Badge>
              ) : state === 'missed' ? (
                <Badge tone="highlight" dot>
                  Missed
                </Badge>
              ) : null
            }
          >
            {date >= today && editing !== date ? (
              <Button
                variant="secondary"
                size="sm"
                aria-label={`${plan.free ? 'Add a session on' : 'Edit'} ${when}`}
                onClick={() => {
                  setEditing(date)
                  setMessage(null)
                }}
              >
                {plan.free ? 'Add' : 'Edit'}
              </Button>
            ) : null}
          </SessionRow>
        ) : (
          <p className="text-sm text-muted">No plan was kept for {when}.</p>
        )}
        {logged.map((r) => (
          // Desktops show the plan beside the month; what was logged is on the runner's dashboard.
          <p
            key={r.id}
            className="rounded-lg bg-accent-soft px-4 py-3 text-sm tabular-nums lg:hidden"
          >
            <strong>Logged:</strong> {runLabel(r)} · {formatKm(r.distanceKm)} km ·{' '}
            {formatDuration(r.durationSec)} · effort {effortOf5(r.effort)}/5
          </p>
        ))}
        {editing === date && plan ? (
          <SessionEditor
            templates={library.data ?? []}
            onKeepTemplate={async (template) => {
              const ok = await desk.saveTemplate(template)
              if (ok) library.reload()
              return ok
            }}
            day={when}
            session={session}
            picks={usual}
            onSave={(next) => change(saveOn(date, next), `Saved ${when}.`)}
            onRemove={() => change(saveOn(date, null), `${when} is a free day now.`)}
            onCancel={() => setEditing(null)}
          />
        ) : null}
      </article>
    )
  }

  return (
    <section className="flex flex-col gap-4 lg:gap-6">
      <h1 tabIndex={-1} className="sr-only">
        {data.trainee.nickname}
      </h1>

      <div role="status">
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      </div>

      {/* Phones: the month, then the day picked and the days after it. Desktops: the day and the
          two after it beside the month, the rest of the month under it. */}
      <div className="grid items-start gap-4 lg:grid-cols-12 lg:gap-6">
        <div className="min-w-0 lg:col-span-7 lg:row-start-1">
          <MonthGrid
            month={month}
            days={monthDays}
            today={today}
            selected={picked}
            limits={limits}
            footer={races.length ? <UpcomingRaces races={races} /> : null}
            onMonth={(m) => {
              setMonth(m)
              setPicked(m.slice(0, 7) === today.slice(0, 7) ? today : m)
              setEditing(null)
              setMessage(null)
            }}
            onSelect={(date) => {
              setPicked(date)
              setEditing(null)
              setMessage(null)
            }}
          />
        </div>

        <section
          aria-label="The day you picked"
          className="flex min-w-0 flex-col gap-3 lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:self-stretch"
        >
          {first.map(day)}
        </section>

        {rest.length ? (
          <section
            aria-label="Later this month"
            className="flex min-w-0 flex-col gap-3 lg:col-span-7 lg:row-start-2"
          >
            {rest.map(day)}
          </section>
        ) : null}

        {/* At the end of the list, the way on, so nobody has to scroll back up. */}
        {month < limits.last ? (
          <div className="lg:col-span-7 lg:row-start-3">
            <Button
              variant="secondary"
              onClick={() => {
                const next = addMonths(month, 1)
                setMonth(next)
                setPicked(next)
                setEditing(null)
                setMessage(null)
                window.scrollTo?.({ top: 0, behavior: 'smooth' })
              }}
            >
              {`Next month: ${monthName(addMonths(month, 1))}`}
              <ChevronRightIcon width={16} height={16} />
            </Button>
          </div>
        ) : null}
      </div>

      {source.invites ? (
        <div className="border-t border-line pt-6">
          <Button
            variant="secondary"
            className="border-danger text-danger hover:enabled:bg-danger-soft"
            onClick={() => void endCoaching(data.trainee.nickname)}
          >
            End coaching
          </Button>
        </div>
      ) : null}
    </section>
  )
}
