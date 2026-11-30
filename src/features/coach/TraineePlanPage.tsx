import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { CoachDesk } from '../../data/coachDesk'
import { useChat } from '../../chat/chatContext'
import { useData } from '../../data/dataContext'
import { weekPlanFor } from '../../data/ledger'
import { addDays, formatShortDate, mondayOf, todayIso, weekdayLabel } from '../../domain/dates'
import { longestRecentKm } from '../../domain/history'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'
import { MAX_WEEKS_AHEAD, sessionTarget } from '../plan/sessionText'
import { CoachError, CoachLoading } from './CoachLoad'
import { END_WARNING } from '../invite/code'
import { SessionEditor } from './SessionEditor'
import { useLoad } from '../../data/useLoad'

/** Another trainee is another page: no open editor or message may carry over. */
export function TraineePlanPage() {
  const { traineeId = '' } = useParams()
  return <TraineePlan key={traineeId} traineeId={traineeId} />
}

function TraineePlan({ traineeId }: { traineeId: string }) {
  const { source } = useData()
  const desk = source.coach as CoachDesk // CoachOnly guards these screens
  const { data, failed, reload } = useLoad(traineeId, () => desk.plan(traineeId))
  const { chats, refresh } = useChat()
  const navigate = useNavigate()
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const chatId = chats?.find((c) => c.iAmCoach && c.active && c.otherId === traineeId)?.id
  const [ahead, setAhead] = useState(0)
  const [editing, setEditing] = useState<string | null>(null)
  const [message, setMessage] = useState<{ tone: 'info' | 'warning'; text: string } | null>(null)
  const [starting, setStarting] = useState(false)
  const busy = useRef(false)
  const today = todayIso()

  const back = (
    <Link to="/coach" className="font-semibold text-accent underline-offset-4 hover:underline">
      All trainees
    </Link>
  )
  if (failed) return <CoachError onRetry={reload} />
  if (data === undefined) return <CoachLoading />
  if (data === null) {
    return (
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Not your trainee</h1>
        <p>You don’t coach this runner (any more), so there is nothing to show.</p>
        <p>{back}</p>
      </section>
    )
  }

  const weekOf = addDays(mondayOf(today), ahead * 7)
  const plan = weekPlanFor(data.weeks, {
    profile: data.profile,
    weekOf,
    longestRecentKm: longestRecentKm({
      profile: data.profile,
      runs: data.runs,
      onDate: ahead === 0 ? today : weekOf,
    }),
  })
  const weekId = plan.id

  function goTo(week: number) {
    setAhead(week)
    setEditing(null)
    setMessage(null)
  }

  async function startEditing() {
    if (busy.current) return
    busy.current = true
    setStarting(true)
    const ok = await desk.prepareWeek(traineeId, plan).catch(() => false)
    busy.current = false
    setStarting(false)
    if (ok) reload()
    setMessage(
      ok ? null : { tone: 'warning', text: 'We couldn’t start this week. Please try again.' },
    )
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

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Your plan</h1>
          <p className="text-lg break-all text-muted">{data.trainee.nickname}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {back}
          <Link
            to={chatId ? `/coach/messages/${chatId}` : '/coach/messages'}
            className="flex min-h-11 items-center rounded-lg border border-control px-5 font-semibold hover:bg-surface"
          >
            Message
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Week {plan.weekNumber}</h2>
          <p className="text-sm text-muted">
            {formatShortDate(plan.startDate)} – {formatShortDate(addDays(plan.startDate, 6))}
            {ahead === 0 ? ' · this week' : ''}
            {weekId ? '' : ' · preview'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => goTo(ahead - 1)}
            disabled={ahead === 0}
            className="disabled:opacity-50"
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            onClick={() => goTo(ahead + 1)}
            disabled={ahead === MAX_WEEKS_AHEAD}
            className="disabled:opacity-50"
          >
            Next week
          </Button>
        </div>
      </div>

      <div role="status">
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      </div>
      {weekId ? null : (
        <div className="flex flex-col gap-3 rounded-xl bg-surface p-4">
          <p className="wrap-anywhere">
            This week is only a preview. Once you start editing it, it stays as you leave it, even
            if {data.trainee.nickname} changes their run days.
          </p>
          <div>
            <Button variant="cta" onClick={() => void startEditing()} disabled={starting}>
              {starting ? 'One moment…' : 'Start editing this week'}
            </Button>
          </div>
        </div>
      )}

      <ol aria-label={`Week ${plan.weekNumber} sessions`} className="flex flex-col gap-3">
        {plan.days.map((day) => {
          const { session } = day
          const when = formatShortDate(day.date)
          const target = sessionTarget(session)
          const past = day.date < today
          return (
            <li
              key={day.date}
              className={`rounded-xl border border-line p-4 ${past ? 'bg-surface' : ''}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-muted">
                    {weekdayLabel(day.day)}, {when.split(' ').slice(1).join(' ')}
                    {past ? ' · over' : ''}
                    {day.editedByCoach ? ' · edited by coach' : ''}
                  </p>
                  <p className="font-semibold wrap-anywhere">
                    {session.title}
                    {target ? ` · ${target}` : ''}
                  </p>
                  {session.detail ? (
                    <p className="text-sm wrap-anywhere whitespace-pre-line text-muted">
                      {session.detail}
                    </p>
                  ) : null}
                </div>
                {weekId && !past && editing !== day.date ? (
                  <Button
                    variant="secondary"
                    className="shrink-0"
                    aria-label={`${day.free ? 'Add a session on' : 'Edit'} ${when}`}
                    onClick={() => {
                      setEditing(day.date)
                      setMessage(null)
                    }}
                  >
                    {day.free ? 'Add' : 'Edit'}
                  </Button>
                ) : null}
              </div>
              {weekId && editing === day.date ? (
                <SessionEditor
                  day={when}
                  session={day.free ? null : session}
                  onSave={(s) => change(desk.saveSession(weekId, day.date, s), `Saved ${when}.`)}
                  onRemove={() =>
                    change(desk.removeSession(weekId, day.date), `${when} is a free day now.`)
                  }
                  onCancel={() => setEditing(null)}
                />
              ) : null}
            </li>
          )
        })}
      </ol>

      {source.invites ? (
        <div className="border-t border-line pt-6">
          <Button
            variant="secondary"
            className="border-danger text-danger"
            onClick={() => void endCoaching(data.trainee.nickname)}
          >
            End coaching
          </Button>
        </div>
      ) : null}
    </section>
  )
}
