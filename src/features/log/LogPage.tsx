import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Link, useSearchParams } from 'react-router'
import { RUN_TYPES } from '../../config/runTypes'
import { formatShortDate, isIsoDate, todayIso } from '../../domain/dates'
import { checkSpike, restDayAdvice, spikeMessage, type GuardMessage } from '../../domain/guard'
import { intensityLabel, personalMaxHr } from '../../domain/intensity'
import { longestRecentKm } from '../../domain/history'
import { formatDuration, formatKm, formatPace, paceFromTime, parseKm } from '../../domain/pace'
import type { Run } from '../../domain/types'
import { useProfile } from '../../profile/profileContext'
import { heartRateShown } from '../../config/privacy'
import { useData } from '../../data/dataContext'
import { afterSave } from '../../data/dataSource'
import { useRuns } from '../../runs/runsContext'
import { Button } from '../../ui/Button'
import { RadioCards, RadioChips, TextArea, TextField } from '../../ui/form'
import { Notice } from '../../ui/Notice'
import { PageHead } from '../../ui/Card'
import {
  draftToRun,
  emptyRunDraft,
  prefilledRunDraft,
  liveIntensity,
  livePace,
  newRunId,
  validateRunDraft,
  type RunDraft,
  type RunDraftErrors,
} from './runDraft'
import { GuardNotice, RestDayAlert } from '../guard/GuardNotice'
import { RunList } from './RunList'
import { usePlanWeeks } from '../../plan/usePlanWeeks'
import { useAchievements, type Achievements } from '../../progress/useAchievements'
import { RewardPanel } from '../progress/RewardPanel'

const EFFORT_OPTIONS = Array.from({ length: 10 }, (_, i) => {
  const n = String(i + 1)
  return { value: n, short: n, label: `Effort ${n} of 10` }
})

const OPTIONAL_FIELDS: (keyof RunDraft)[] = [
  'climbM',
  'avgHeartRate',
  'maxHeartRate',
  'splits',
  'notes',
]

export function LogPage() {
  const { runs, addRuns, deleteRun } = useRuns()
  const { profile } = useProfile()
  const { source } = useData()
  const [busy, setBusy] = useState(false)
  // Kept after a failed save, so trying again can't log the same run twice.
  const pendingId = useRef<string | null>(null)
  const today = todayIso()
  // "Did it" on the plan opens this form with the date and distance filled in.
  const [params] = useSearchParams()
  const [draft, setDraft] = useState<RunDraft>(() => prefilledRunDraft(params, today))
  // From the plan: start in the first field that's still empty (distance for a timed session).
  const startIn = params.has('date') ? (draft.distanceKm ? 'run-duration' : 'run-distance') : null
  const [firstField] = useState(startIn)
  useEffect(() => {
    if (firstField) document.getElementById(firstField)?.focus()
  }, [firstField])
  const [errors, setErrors] = useState<RunDraftErrors>({})
  const [showMore, setShowMore] = useState(false)
  const [status, setStatus] = useState<{
    tone: 'info' | 'warning'
    text: string
    guard: GuardMessage | null
  } | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const weeks = usePlanWeeks()
  const now = useAchievements(weeks)
  const [reward, setReward] = useState<{
    before: Achievements
    calm: boolean
    runId: string
  } | null>(null)
  // An account pays on the server: wait until the new rewards have arrived.
  const paidNow =
    reward && now && (source.kind === 'browser' || now.events !== reward.before.events)
  const pace = livePace(draft)
  const showHr = heartRateShown(source.kind === 'account')
  const maxHr = showHr && profile ? personalMaxHr(profile.age, runs) : null
  const intensity = profile ? liveIntensity(draft, profile.age, runs, today) : null

  /** Spike guard: compares a distance with the longest run in the 30 days before `date`. */
  const spikeFor = (km: number, date: string, when: 'draft' | 'logged') =>
    spikeMessage(km, checkSpike(km, longestRecentKm({ profile, runs, onDate: date })), when)

  // Warn while typing, before the run is saved. Never blocks saving.
  const draftKm = parseKm(draft.distanceKm)
  const draftWarning =
    draftKm && isIsoDate(draft.date) ? spikeFor(draftKm, draft.date, 'draft') : null

  // Runs that were a big jump when they happened get a tag in the list.
  const spikeRunIds = new Set(
    runs
      .filter(
        (r) =>
          checkSpike(r.distanceKm, longestRecentKm({ profile, runs, onDate: r.date })).status ===
          'spike',
      )
      .map((r) => r.id),
  )

  function update(patch: Partial<RunDraft>) {
    setDraft((d) => ({ ...d, ...patch }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !(key in patch))))
    setStatus(null)
    setReward(null)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const found = validateRunDraft(draft, today)
    if (Object.keys(found).length > 0) {
      // Open "More details" if the problem is in there, then focus the first error.
      flushSync(() => {
        setErrors(found)
        if (OPTIONAL_FIELDS.some((f) => found[f])) setShowMore(true)
      })
      const first = formRef.current?.querySelector(
        '[data-invalid] input, [data-invalid] textarea, [data-invalid] select',
      )
      if (first instanceof HTMLElement) first.focus()
      return
    }

    const run = draftToRun(draft, {
      id: (pendingId.current ??= newRunId()),
      now: new Date(),
      today,
    })
    const guard = spikeFor(run.distanceKm, run.date, 'logged') // checked before it joins the history
    const summary = `${formatKm(run.distanceKm)} km in ${formatDuration(run.durationSec)} (${formatPace(
      paceFromTime(run.durationSec, run.distanceKm),
    )} /km)`
    const before = now
    const calm = guard?.tone === 'warning' || restDayAdvice([...runs, run], today) !== null
    setBusy(true)
    setReward(null)
    afterSave(addRuns([run]), (saved) => {
      setBusy(false)
      if (!saved && source.kind === 'account') {
        // Keep the form: nothing was saved, so nothing may disappear.
        setStatus({
          tone: 'warning',
          text: 'We couldn’t save this run. Your entry is still here; please try again.',
          guard: null,
        })
        return
      }
      pendingId.current = null
      if (before) setReward({ before, calm, runId: run.id })
      setStatus(
        saved
          ? { tone: 'info', text: `Saved: ${summary}.`, guard }
          : {
              tone: 'warning',
              text: `Logged ${summary}, but this browser didn’t let us save it. It’ll be gone when you close the tab.`,
              guard,
            },
      )
      setDraft({ ...emptyRunDraft(today), date: draft.date })
      setErrors({})
      setShowMore(false)
    })
  }

  function handleDelete(run: Run) {
    const ok = window.confirm(
      `Delete the ${formatKm(run.distanceKm)} km run from ${formatShortDate(run.date)}? This can’t be undone.`,
    )
    if (!ok) return
    afterSave(deleteRun(run.id), (deleted) => {
      if (!deleted && source.kind === 'account') {
        setStatus({
          tone: 'warning',
          text: 'We couldn’t delete that run. It’s still in your log.',
          guard: null,
        })
      }
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="log-heading" className="flex flex-col gap-6">
        <PageHead
          id="log-heading"
          eyebrow={formatShortDate(today)}
          title="Log a run"
          aside={
            <Link
              to="/import"
              className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline-offset-4 hover:underline"
            >
              Import from Garmin (CSV)
            </Link>
          }
        />

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          noValidate
          inert={busy}
          className="flex flex-col gap-8 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField
              id="run-date"
              label="Date"
              type="date"
              max={today}
              value={draft.date}
              onChange={(e) => update({ date: e.target.value })}
              error={errors.date}
              className="max-w-xs"
            />
            <TextField
              id="run-distance"
              label="Distance (km)"
              inputMode="decimal"
              placeholder="8.5"
              autoComplete="off"
              value={draft.distanceKm}
              onChange={(e) => update({ distanceKm: e.target.value })}
              error={errors.distanceKm}
              className="max-w-xs"
            />
            <TextField
              id="run-duration"
              label="Time (mm:ss or h:mm:ss)"
              placeholder="47:00"
              autoComplete="off"
              value={draft.duration}
              onChange={(e) => update({ duration: e.target.value })}
              error={errors.duration}
              className="max-w-xs"
            />
          </div>

          <p className="-mt-4 text-sm text-muted" aria-live="polite">
            {pace ? (
              <>
                Pace{' '}
                <span className="font-semibold text-ink tabular-nums">{formatPace(pace)} /km</span>
              </>
            ) : (
              'Pace appears once distance and time are filled in.'
            )}
          </p>

          <div aria-live="polite" className="-mt-4 empty:hidden">
            {draftWarning ? <GuardNotice message={draftWarning} /> : null}
          </div>

          <RadioCards
            name="run-type"
            legend="Type"
            options={RUN_TYPES.map((t) => ({
              value: t.id,
              label: t.label,
              description: t.description,
            }))}
            value={draft.type}
            onChange={(type) => update({ type })}
            className="grid-cols-2 lg:grid-cols-4"
            compact
          />

          <RadioChips
            name="run-effort"
            legend="Effort"
            hint="How hard did it feel? 1 = very easy, 10 = all-out."
            options={EFFORT_OPTIONS}
            value={draft.effort || null}
            onChange={(effort) => update({ effort })}
            error={errors.effort}
          />

          <details
            open={showMore}
            onToggle={(e) => setShowMore(e.currentTarget.open)}
            className="rounded-lg border border-hairline bg-paper p-4"
          >
            <summary className="cursor-pointer font-medium">More details (optional)</summary>
            <div className="mt-4 flex flex-col gap-6">
              <TextField
                id="run-climb"
                label="Climbing (m)"
                hint="Total metres up. Leave empty if you don’t know; 0 means flat."
                inputMode="numeric"
                autoComplete="off"
                value={draft.climbM}
                onChange={(e) => update({ climbM: e.target.value })}
                error={errors.climbM}
                className="max-w-40"
              />
              {showHr ? (
                <>
                  <TextField
                    id="run-hr"
                    label="Average heart rate (bpm)"
                    inputMode="numeric"
                    autoComplete="off"
                    value={draft.avgHeartRate}
                    onChange={(e) => update({ avgHeartRate: e.target.value })}
                    error={errors.avgHeartRate}
                    className="max-w-40"
                  />
                  <TextField
                    id="run-max-hr"
                    label="Highest heart rate (bpm)"
                    inputMode="numeric"
                    autoComplete="off"
                    value={draft.maxHeartRate}
                    onChange={(e) => update({ maxHeartRate: e.target.value })}
                    error={errors.maxHeartRate}
                    className="max-w-40"
                  />
                </>
              ) : null}
              <p aria-live="polite" className="text-sm empty:hidden">
                {intensity ? (
                  <>
                    Intensity <strong>{intensityLabel(intensity)}</strong>
                  </>
                ) : null}
              </p>
              <TextField
                id="run-splits"
                label="Km splits (min:sec per km)"
                hint="Separated by commas, like 5:31, 5:28, 5:40. Shows where in the run you speed up or fade."
                autoComplete="off"
                value={draft.splits}
                onChange={(e) => update({ splits: e.target.value })}
                error={errors.splits}
                className="max-w-xl"
              />
              <TextArea
                id="run-notes"
                label="Notes"
                value={draft.notes}
                onChange={(e) => update({ notes: e.target.value })}
                error={errors.notes}
              />
            </div>
          </details>

          <div className="flex flex-col gap-4">
            <div>
              <Button type="submit" variant="cta" disabled={busy}>
                {busy ? 'Saving…' : 'Save run'}
              </Button>
            </div>
            <div role="status">
              {status ? (
                <div className="flex flex-col gap-3">
                  <Notice tone={status.tone}>{status.text}</Notice>
                  {status.guard ? <GuardNotice message={status.guard} /> : null}
                </div>
              ) : null}
            </div>
            <RestDayAlert />
            <div aria-live="polite">
              {reward && now && paidNow ? (
                <RewardPanel
                  before={reward.before}
                  after={now}
                  calm={reward.calm}
                  voice={profile ? { runner: profile.look.runner, runId: reward.runId } : undefined}
                />
              ) : null}
            </div>
          </div>
        </form>
      </section>

      <section
        aria-labelledby="runs-heading"
        className="flex flex-col gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6"
      >
        <h2 id="runs-heading" className="text-xl font-bold">
          Your runs {runs.length ? <span className="text-muted">({runs.length})</span> : null}
        </h2>
        <RunList
          runs={runs}
          maxHr={maxHr}
          showHeartRate={showHr}
          spikeRunIds={spikeRunIds}
          onDelete={handleDelete}
        />
      </section>
    </div>
  )
}
