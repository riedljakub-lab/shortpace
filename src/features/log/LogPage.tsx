import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { useSearchParams } from 'react-router'
import { fromLabel, LABEL_EFFORT, labelOf, runLabel, SESSION_LABELS } from '../../config/runTypes'
import { formatShortDate, isIsoDate, todayIso } from '../../domain/dates'
import {
  checkSpike,
  paceWarning,
  restDayAdvice,
  spikeMessage,
  type GuardMessage,
} from '../../domain/guard'
import { intensityLabel, personalMaxHr } from '../../domain/intensity'
import { longestRecentKm, usualDistances } from '../../domain/history'
import {
  formatDuration,
  formatKm,
  formatPace,
  paceFromTime,
  parseDuration,
  parseKm,
} from '../../domain/pace'
import type { Run } from '../../domain/types'
import { useProfile } from '../../profile/profileContext'
import { heartRateShown } from '../../config/privacy'
import { useData } from '../../data/dataContext'
import { afterSave } from '../../data/dataSource'
import { useRuns } from '../../runs/runsContext'
import { Button } from '../../ui/Button'
import { TextArea, TextField } from '../../ui/form'
import { DayPick } from '../../ui/DayPick'
import { DurationField } from '../../ui/DurationField'
import { Slider } from '../../ui/Slider'
import { WheelPanel } from '../../ui/WheelPicker'
import { PaceRow } from './PaceRow'
import { StepField } from '../../ui/StepField'
import { EffortPicker } from '../../ui/EffortPicker'
import { isTouch } from '../../ui/touch'
import { RunTagPicker } from '../../ui/RunTag'
import { SessionCard } from '../../ui/SessionCard'
import { weekPlanFor } from '../../data/ledger'
import { dayAction } from '../plan/sessionText'
import { mondayOf } from '../../domain/dates'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { progression } from '../../domain/levels'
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
import { Scissors } from '../progress/LevelUpMoment'

const LABEL_IDS = SESSION_LABELS.map((l) => l.id)
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i)
const KM_WHEEL = upTo(51)
const NOTE_MIN = 5
const TENTHS = upTo(10)

const OPTIONAL_FIELDS: (keyof RunDraft)[] = ['avgHeartRate', 'maxHeartRate']

export function LogPage() {
  const { runs, addRuns, deleteRun } = useRuns()
  const { profile } = useProfile()
  const { source } = useData()
  const [busy, setBusy] = useState(false)
  // Kept after a failed save, so trying again can't log the same run twice.
  const pendingId = useRef<string | null>(null)
  const today = todayIso()
  // "Did it" on the plan opens this form with the date and distance filled in.
  const [params, setParams] = useSearchParams()
  const [draft, setDraft] = useState<RunDraft>(() => prefilledRunDraft(params, today))
  // From the plan with distance and time known: one tap to confirm, "Adjust" opens the form.
  const [planned, setPlanned] = useState(
    () => params.has('date') && draft.distanceKm !== '' && draft.duration !== '',
  )
  const plannedTitle = params.get('title')
  // From the plan: start in the first field that's still empty (distance for a timed session).
  const startIn = params.has('date') ? (draft.distanceKm ? 'run-duration' : 'run-distance') : null
  const [firstField, setFirstField] = useState(planned ? null : startIn)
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
  // The note is out of the way until you ask for it; then it has to say something.
  const [noteOpen, setNoteOpen] = useState(draft.notes !== '')
  const formRef = useRef<HTMLFormElement>(null)
  // The shorts get a snip after each saved run (a little thank-you, not a level).
  const [snipped, setSnipped] = useState(false)
  const [feedbackOnTop, setFeedbackOnTop] = useState(false)
  const weeks = usePlanWeeks()
  const now = useAchievements(weeks)
  // Planned days with no run yet are dashed in the date row.
  const plannedDays = new Set(
    profile
      ? weekPlanFor(weeks, {
          profile,
          weekOf: mondayOf(today),
          longestRecentKm: longestRecentKm({ profile, runs, onDate: today }),
        })
          .days.filter((d) => dayAction(d, today, runs) === 'todo')
          .map((d) => d.date)
      : [],
  )
  const [reward, setReward] = useState<{
    before: Achievements
    calm: boolean
    runId: string
  } | null>(null)
  // An account pays on the server: wait until the new rewards have arrived.
  const paidNow =
    reward && now && (source.kind === 'browser' || now.events !== reward.before.events)
  const pace = livePace(draft)
  const touch = isTouch()
  // The distances you usually run, one tap away.
  const usual = usualDistances(runs, today)
  const showHr = heartRateShown(source.kind === 'account')
  const maxHr = showHr && profile ? personalMaxHr(profile.age, runs) : null
  const intensity = profile ? liveIntensity(draft, profile.age, runs, today) : null

  /** Spike guard: compares a distance with the longest run in the 30 days before `date`. */
  const spikeFor = (km: number, date: string, when: 'draft' | 'logged') =>
    spikeMessage(km, checkSpike(km, longestRecentKm({ profile, runs, onDate: date })), when)

  // Only real warnings while typing, no tips. Never blocks saving.
  const draftKm = parseKm(draft.distanceKm)
  const draftWarning =
    draftKm && isIsoDate(draft.date) ? spikeFor(draftKm, draft.date, 'draft') : null

  const paceAlert = pace ? paceWarning(pace, profile?.goalPaceSecPerKm, labelOf(draft)) : null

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
    setSnipped(false)
    setFeedbackOnTop(false)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFeedbackOnTop(false)
    save()
  }

  function save() {
    if (busy) return
    const found = validateRunDraft(draft, today)
    if (noteOpen && draft.notes.trim().length < NOTE_MIN) {
      found.notes = `Write at least ${NOTE_MIN} letters, or save without a note.`
    }
    if (Object.keys(found).length > 0) {
      setPlanned(false)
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
      setNoteOpen(false)
      setPlanned(false)
      setSnipped(true)
      // Drop the plan's details from the address: a reload or Back must not offer "Done" again.
      if (params.size) setParams({}, { replace: true })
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

  // What a save says, under Save run; at the top after Done, where your eyes still are.
  const feedback = (
    <>
      <div role="status">
        {status ? (
          <div className="flex flex-col gap-3">
            <Notice tone={status.tone}>{status.text}</Notice>
            {status.guard ? <GuardNotice message={status.guard} /> : null}
          </div>
        ) : null}
      </div>
      <RestDayAlert />
      {snipped && profile ? <Snip profile={profile} runs={runs} today={today} /> : null}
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
    </>
  )

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="log-heading" className="flex flex-col gap-6">
        {/* The bottom bar already says Log; the heading is for screen readers on phones. */}
        <div className="max-lg:sr-only">
          <PageHead id="log-heading" eyebrow={formatShortDate(today)} title="Log a run" />
        </div>

        {feedbackOnTop ? <div className="flex flex-col gap-4">{feedback}</div> : null}

        {planned ? (
          <section aria-labelledby="planned-title">
            <SessionCard
              dark
              tag={labelOf(draft)}
              date={formatShortDate(draft.date)}
              title={plannedTitle ?? runLabel(draft)}
              headingId="planned-title"
              km={draft.distanceKm}
              time={draft.duration}
              note={params.get('note') ?? undefined}
              coach={params.get('coach') === '1' ? 'From your coach' : null}
            >
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="cta"
                  disabled={busy}
                  onClick={() => {
                    setFeedbackOnTop(true)
                    save()
                  }}
                >
                  {busy ? 'Saving…' : 'Done'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setPlanned(false)
                    setFirstField('run-distance')
                  }}
                >
                  Adjust
                </Button>
              </div>
            </SessionCard>
          </section>
        ) : null}

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          noValidate
          inert={busy}
          hidden={planned}
          className="flex flex-col gap-6 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6"
        >
          <DayPick
            value={draft.date}
            today={today}
            runs={runs}
            planned={plannedDays}
            onChange={(date) => update({ date })}
            error={errors.date}
          />

          <div className="flex flex-col gap-1">
            {touch ? (
              // A finger gets a slider and clock drums; no keyboard pops up.
              <div className="flex flex-col gap-5">
                <Slider
                  id="run-distance"
                  label="Distance"
                  unit="km"
                  max={50}
                  step={0.1}
                  picks={usual}
                  value={draft.distanceKm}
                  onChange={(distanceKm) => update({ distanceKm })}
                  error={errors.distanceKm}
                  wheel={(close) => {
                    // Drums like the time: whole km and tenths.
                    const km = parseKm(draft.distanceKm) ?? 0
                    const [whole, tenth] = [Math.floor(km), Math.round((km % 1) * 10) % 10]
                    const set = (w: number, t: number) =>
                      update({ distanceKm: w || t ? String((w * 10 + t) / 10) : '' })
                    return (
                      <WheelPanel
                        onDone={close}
                        columns={[
                          {
                            label: 'Km',
                            values: KM_WHEEL,
                            value: whole,
                            onChange: (w) => set(w, tenth),
                          },
                          {
                            label: 'Tenths',
                            values: TENTHS,
                            value: tenth,
                            format: (t) => `.${t}`,
                            onChange: (t) => set(whole, t),
                          },
                        ]}
                      />
                    )
                  }}
                />
                <DurationField
                  id="run-duration"
                  label="Time"
                  value={draft.duration}
                  onChange={(duration) => update({ duration })}
                  error={errors.duration}
                />
                <Slider
                  id="run-climb"
                  label="Elevation"
                  unit="m"
                  max={2000}
                  step={10}
                  hint="Metres up. Leave it unset if you don’t know."
                  value={draft.climbM}
                  onChange={(climbM) => update({ climbM })}
                  error={errors.climbM}
                />
              </div>
            ) : (
              // A mouse and keyboard: type, or nudge with − and + and the arrow keys.
              <div className="grid items-start gap-5 md:grid-cols-3 md:gap-4">
                <StepField
                  id="run-distance"
                  label="Distance (km)"
                  name="distance"
                  placeholder="8.5"
                  step={0.5}
                  start={5}
                  parse={parseKm}
                  format={(n) => String(n)}
                  picks={usual.map((v) => ({ value: v, label: String(v) }))}
                  value={draft.distanceKm}
                  onChange={(distanceKm) => update({ distanceKm })}
                  error={errors.distanceKm}
                />
                <StepField
                  id="run-duration"
                  label="Time"
                  name="time"
                  placeholder="47:00"
                  inputMode="text"
                  step={60}
                  start={30 * 60}
                  parse={parseDuration}
                  format={formatDuration}
                  value={draft.duration}
                  onChange={(duration) => update({ duration })}
                  error={errors.duration}
                />
                <StepField
                  id="run-climb"
                  label="Elevation (m)"
                  name="elevation"
                  placeholder="Optional"
                  inputMode="numeric"
                  step={10}
                  start={10}
                  parse={(t) => (/^\d{1,5}$/.test(t.trim()) ? Number(t.trim()) : null)}
                  format={(n) => String(Math.round(n))}
                  value={draft.climbM}
                  onChange={(climbM) => update({ climbM })}
                  error={errors.climbM}
                />
              </div>
            )}
            {pace ? <PaceRow pace={pace} goal={profile?.goalPaceSecPerKm} /> : null}
          </div>

          <div aria-live="polite" className="-mt-2 flex flex-col gap-3 empty:hidden">
            {paceAlert ? <GuardNotice message={paceAlert} /> : null}
            {draftWarning?.tone === 'warning' ? <GuardNotice message={draftWarning} /> : null}
          </div>

          <RunTagPicker
            label="Session"
            meter={false}
            name="run-label"
            options={LABEL_IDS}
            value={labelOf(draft)}
            onChange={(id) => update({ ...fromLabel(id), effort: String(LABEL_EFFORT[id]) })}
          />

          <EffortPicker
            value={draft.effort}
            onChange={(effort) => update({ effort })}
            error={errors.effort}
          />

          {showHr ? (
            <details
              open={showMore}
              onToggle={(e) => setShowMore(e.currentTarget.open)}
              className="rounded-lg border border-hairline bg-paper p-4"
            >
              <summary className="cursor-pointer font-medium">Heart rate (optional)</summary>
              <div className="mt-4 flex flex-col gap-6">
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
                <p aria-live="polite" className="text-sm empty:hidden">
                  {intensity ? (
                    <>
                      Intensity <strong>{intensityLabel(intensity)}</strong>
                    </>
                  ) : null}
                </p>
              </div>
            </details>
          ) : null}

          <div className="flex flex-col gap-4">
            {noteOpen ? (
              <TextArea
                id="run-notes"
                label="Note"
                hint={`How it went, in your words. At least ${NOTE_MIN} letters.`}
                value={draft.notes}
                onChange={(e) => update({ notes: e.target.value })}
                error={errors.notes}
              />
            ) : null}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" variant="cta" disabled={busy}>
                {busy ? 'Saving…' : noteOpen ? 'Save with note' : 'Save run'}
              </Button>
              {noteOpen ? (
                <Button
                  // Its own key: the tap that opened the note must not reach this one.
                  key="without"
                  variant="ghost"
                  onClick={() => {
                    update({ notes: '' })
                    setNoteOpen(false)
                  }}
                >
                  Without a note
                </Button>
              ) : (
                <Button
                  key="with"
                  variant="ctaInverse"
                  onClick={() => {
                    flushSync(() => setNoteOpen(true))
                    document.getElementById('run-notes')?.focus()
                  }}
                >
                  Save with note
                </Button>
              )}
            </div>
            {feedbackOnTop ? null : feedback}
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

/**
 * A little thank-you after a saved run: scissors cross the shorts' hem. The level (the real
 * length) doesn't change here; this only celebrates. Still with reduced motion.
 */
function Snip({
  profile,
  runs,
  today,
}: {
  profile: NonNullable<ReturnType<typeof useProfile>['profile']>
  runs: readonly Run[]
  today: string
}) {
  const level = progression(profile, runs, today).level
  return (
    <div aria-hidden="true" className="relative w-fit overflow-hidden rounded-lg">
      <RunnerAvatar
        runner={profile.look.runner}
        sex={profile.sex}
        level={level}
        crop="tile"
        size={104}
        decorative
      />
      <span className="absolute inset-x-1 top-[62%] border-t-2 border-dashed border-highlight" />
      <span className="absolute top-[55%] right-0">
        <Scissors className="h-6" />
      </span>
    </div>
  )
}
