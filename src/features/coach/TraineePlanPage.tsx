import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { CoachDesk, SessionEdit } from '../../data/coachDesk'
import { useChat } from '../../chat/chatContext'
import { useData } from '../../data/dataContext'
import { weekPlanFor } from '../../data/ledger'
import {
  addDays,
  formatDateRange,
  formatShortDate,
  mondayOf,
  todayIso,
  weekdayLabel,
} from '../../domain/dates'
import { formatKm } from '../../domain/pace'
import type { WeekPlan } from '../../domain/plan'
import type { Run } from '../../domain/types'
import { weekProgress } from '../../domain/weekProgress'
import { buttonClass } from '../../ui/buttonClass'
import { Eyebrow, HeroBar, HeroCard } from '../../ui/Card'
import { DayPills } from '../../ui/charts'
import { MessageIcon } from '../../ui/icons'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { longestRecentKm } from '../../domain/history'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'
import { MAX_WEEKS_AHEAD, sessionTag } from '../plan/sessionText'
import { SessionRow } from '../../ui/SessionRow'
import { minutesText } from '../log/runDraft'
import { CoachError, CoachLoading } from './CoachLoad'
import { RunnerSwitch } from './RunnerSwitch'
import { END_WARNING } from '../invite/code'
import { SessionEditor } from './SessionEditor'
import { MonthGrid } from './MonthGrid'
import { weeksOfMonth } from '../../domain/month'
import { Segmented } from '../../ui/Segmented'
import { useLoad } from '../../data/useLoad'

const VIEWS = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
] as const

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
  const [view, setView] = useState<'week' | 'month'>('week')
  const [month, setMonth] = useState(() => `${today.slice(0, 7)}-01`)
  const [picked, setPicked] = useState<string | null>(null)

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
  const planOf = (weekOf: string) =>
    weekPlanFor(weeks, { profile, weekOf, longestRecentKm: longest })
  const plan = planOf(addDays(mondayOf(today), ahead * 7))
  const weekId = plan.id

  const monthDays = view === 'month' ? weeksOfMonth(month).flatMap((m) => planOf(m).days) : []
  const pickedDay = monthDays.find((d) => d.date === picked)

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
      setPicked(null)
      setMessage({ tone: 'info', text: done })
      reload()
    }
    return ok
  }

  return (
    <section className="flex flex-col gap-6">
      {/* Phones: only the name and the Message button, stuck to the top. */}
      <div className="flex items-center gap-4 max-sm:sticky max-sm:top-0 max-sm:z-20 max-sm:-mx-4 max-sm:bg-canvas/90 max-sm:px-4 max-sm:py-2 max-sm:backdrop-blur">
        <RunnerAvatar
          runner={data.trainee.look.runner}
          sex={data.trainee.sex}
          level={1}
          crop="square"
          size={56}
          decorative
          className="shrink-0 rounded-full max-sm:hidden"
        />
        <div className="relative flex min-w-0 flex-1 items-center gap-1">
          <h1
            tabIndex={-1}
            className="min-w-0 truncate font-display text-2xl font-bold tracking-tight outline-none sm:text-4xl"
          >
            {data.trainee.nickname}
          </h1>
          <RunnerSwitch />
        </div>
        <Link
          to={chatId ? `/coach/messages/${chatId}` : '/coach/messages'}
          className={`${buttonClass('secondary')} shrink-0 max-sm:rounded-full max-sm:px-3`}
        >
          <MessageIcon width={18} height={18} />
          <span className="max-sm:sr-only">Message</span>
        </Link>
      </div>
      <div className="-mt-3 flex flex-col gap-1">
        <Eyebrow>{`Week ${plan.weekNumber} · ${formatDateRange(plan.startDate, addDays(plan.startDate, 6))}`}</Eyebrow>
        {data.trainee.realName ? (
          <p className="break-all text-muted">{data.trainee.realName}</p>
        ) : null}
      </div>

      <Segmented
        size="sm"
        label="Plan shown"
        name="plan-view"
        options={VIEWS}
        value={view}
        onChange={(id) => {
          setView(id)
          setEditing(null)
          setPicked(null)
          setMessage(null)
        }}
      />

      <div role="status">
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      </div>

      {view === 'month' ? (
        <>
          <MonthGrid
            month={month}
            days={monthDays}
            today={today}
            selected={picked}
            onMonth={(m) => {
              setMonth(m)
              setPicked(null)
              setMessage(null)
            }}
            onSelect={(date) => {
              setPicked(date)
              setMessage(null)
            }}
          />
          {pickedDay ? (
            <SessionEditor
              key={pickedDay.date}
              day={formatShortDate(pickedDay.date)}
              session={pickedDay.free ? null : pickedDay.session}
              onSave={(s) =>
                change(saveOn(pickedDay.date, s), `Saved ${formatShortDate(pickedDay.date)}.`)
              }
              onRemove={() =>
                change(
                  saveOn(pickedDay.date, null),
                  `${formatShortDate(pickedDay.date)} is a free day now.`,
                )
              }
              onCancel={() => setPicked(null)}
            />
          ) : (
            <p className="text-sm text-muted">Tap a day from today on to edit it.</p>
          )}
        </>
      ) : (
        <>
          {ahead === 0 ? <RunnerWeek plan={plan} runs={data.runs} today={today} /> : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">Week {plan.weekNumber}</h2>
              <p className="text-sm text-muted">
                {formatShortDate(plan.startDate)} – {formatShortDate(addDays(plan.startDate, 6))}
                {ahead === 0 ? ' · this week' : ''}
                {weekId ? '' : ' · preview'}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => goTo(ahead - 1)}
                disabled={ahead === 0}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => goTo(ahead + 1)}
                disabled={ahead === MAX_WEEKS_AHEAD}
              >
                Next week
              </Button>
            </div>
          </div>

          {weekId ? null : (
            <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-surface shadow-card p-4">
              <p className="wrap-anywhere">
                This week is only a preview. Once you start editing it, it stays as you leave it,
                even if {data.trainee.nickname} changes their run days.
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
              const past = day.date < today
              return (
                <li key={day.date} aria-current={day.date === today ? 'date' : undefined}>
                  <SessionRow
                    today={day.date === today}
                    past={past}
                    tag={sessionTag(session)}
                    date={day.date}
                    title={session.title}
                    km={session.targetKm === undefined ? undefined : formatKm(session.targetKm)}
                    time={
                      session.targetMin === undefined ? undefined : minutesText(session.targetMin)
                    }
                    note={session.detail}
                    coach={day.editedByCoach ? 'Set by coach' : null}
                  >
                    {weekId && !past && editing !== day.date ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`${day.free ? 'Add a session on' : 'Edit'} ${when}`}
                        onClick={() => {
                          setEditing(day.date)
                          setMessage(null)
                        }}
                      >
                        {day.free ? 'Add' : 'Edit'}
                      </Button>
                    ) : null}
                  </SessionRow>
                  {weekId && editing === day.date ? (
                    <SessionEditor
                      day={when}
                      session={day.free ? null : session}
                      onSave={(s) =>
                        change(desk.saveSession(weekId, day.date, s), `Saved ${when}.`)
                      }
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
        </>
      )}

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

/** The hero: this runner's km and runs this week, and the week as day tiles. */
function RunnerWeek({
  plan,
  runs,
  today,
}: {
  plan: WeekPlan
  runs: readonly Run[]
  today: string
}) {
  const w = weekProgress(plan, runs, today)
  return (
    <HeroCard
      label="Their week"
      eyebrow="Km this week"
      value={formatKm(w.doneKm)}
      unit="km"
      meta={
        <>
          {w.plannedRuns ? (
            <HeroBar
              value={w.doneRuns}
              goal={w.plannedRuns}
              label={`${w.doneRuns} of ${w.plannedRuns} planned runs done`}
            />
          ) : null}
          <span>
            <strong className="font-semibold text-on-hero">
              {w.doneRuns} of {w.plannedRuns} runs
            </strong>
            {w.plannedKm ? ` · ${formatKm(w.plannedKm)} km planned` : ''}
          </span>
        </>
      }
    >
      <div className="rounded-lg bg-canvas p-2 text-ink">
        <DayPills
          label="Their week at a glance"
          days={plan.days.map((d, i) => {
            const p = w.days[i]
            const km = p?.doneKm || p?.plannedKm
            return {
              day: weekdayLabel(d.day).slice(0, 3),
              full: weekdayLabel(d.day),
              value: km ? formatKm(km) : undefined,
              state: p?.state ?? 'planned',
            }
          })}
        />
      </div>
    </HeroCard>
  )
}
