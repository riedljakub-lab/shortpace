import { useEffect, useRef, useState, type FormEvent } from 'react'
import { RunTagPicker } from '../../ui/RunTag'
import { flushSync } from 'react-dom'
import type { SessionEdit } from '../../data/coachDesk'
import type { PlannedSession } from '../../domain/plan'
import { LOG_LIMITS } from '../../config/logRules'
import { formatDuration, parseDuration } from '../../domain/pace'
import { DistanceField } from '../../ui/DistanceField'
import { DurationField } from '../../ui/DurationField'
import { StepField } from '../../ui/StepField'
import { isTouch } from '../../ui/touch'
import { Button } from '../../ui/Button'
import { TextArea, TextField } from '../../ui/form'
import { Notice } from '../../ui/Notice'
import {
  draftTag,
  draftToSession,
  hasNumbers,
  TAG_IDS,
  ownNote,
  sessionDraft,
  validateSession,
  withoutNote,
  withTag,
  type SessionDraft,
  type SessionErrors,
} from './sessionDraft'

const NOTE_MIN = LOG_LIMITS.minNoteLength
const wholeMin = (text: string) => (/^\d{1,4}$/.test(text.trim()) ? Number(text.trim()) : null)

export function SessionEditor({
  day,
  session,
  picks,
  onSave,
  onRemove,
  onCancel,
}: {
  /** "Tue 1 Dec", for the labels. */
  day: string
  /** null = a free day: the coach adds one. */
  session: PlannedSession | null
  /** The distances this runner usually runs, one tap away. */
  picks: readonly number[]
  onSave: (session: SessionEdit) => Promise<boolean>
  onRemove: () => Promise<boolean>
  onCancel: () => void
}) {
  const [original] = useState(() => sessionDraft(session))
  const [draft, setDraft] = useState(original)
  const [errors, setErrors] = useState<SessionErrors>({})
  // As in the Log: the note is out of the way until the coach wants to write one.
  const [noteOpen, setNoteOpen] = useState(() => ownNote(original))
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const working = useRef(false)
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => form.current?.querySelector<HTMLInputElement>('input:checked')?.focus(), [])

  function update(patch: Partial<SessionDraft>) {
    setDraft((d) => ({ ...d, ...patch }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !(key in patch))))
    setFailed(false)
  }

  async function run(action: () => Promise<boolean>) {
    if (working.current) return
    working.current = true
    setBusy(true)
    setFailed(false)
    const ok = await action().catch(() => false)
    working.current = false
    setBusy(false)
    setFailed(!ok)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const found = validateSession(draft)
    if (noteOpen && draft.detail !== original.detail && draft.detail.trim().length < NOTE_MIN) {
      found.detail = `Write at least ${NOTE_MIN} letters, or save without a note.`
    }
    if (Object.keys(found).length) {
      flushSync(() => setErrors(found))
      const first = form.current?.querySelector('[data-invalid] input, [data-invalid] textarea')
      if (first instanceof HTMLElement) first.focus()
      return
    }
    void run(() => onSave(draftToSession(draft)))
  }

  const withNote = session ? 'Save with note' : 'Add with note'
  return (
    <form
      ref={form}
      aria-label={`Edit ${day}`}
      onSubmit={handleSubmit}
      noValidate
      inert={busy}
      className="mt-3 flex flex-col gap-4 rounded-xl bg-canvas p-4"
    >
      <RunTagPicker
        label="Session"
        name="session-tag"
        options={TAG_IDS}
        value={draftTag(draft)}
        onChange={(tag) => {
          const next = withTag(draft, tag, original)
          // An open, still empty note stays empty.
          setDraft(noteOpen && !draft.detail.trim() ? { ...next, detail: '' } : next)
          setErrors({})
          setFailed(false)
        }}
      />
      <TextField
        id="session-title"
        label="Title"
        value={draft.title}
        onChange={(e) => update({ title: e.target.value })}
        error={errors.title}
        className="max-w-md"
      />
      {!hasNumbers(draft.kind) ? null : (
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <DistanceField
            id="session-km"
            picks={picks}
            value={draft.km}
            onChange={(km) => update({ km })}
            error={errors.km}
          />
          {isTouch() ? (
            <DurationField
              id="session-min"
              label="Time"
              seconds={false}
              value={wholeMin(draft.min) ? formatDuration(Number(draft.min) * 60) : ''}
              onChange={(time) => {
                const sec = parseDuration(time)
                update({ min: sec ? String(Math.round(sec / 60)) : '' })
              }}
              error={errors.min}
            />
          ) : (
            <StepField
              id="session-min"
              label="Time (min)"
              name="time"
              placeholder="45"
              inputMode="numeric"
              step={5}
              start={30}
              parse={wholeMin}
              format={String}
              value={draft.min}
              onChange={(min) => update({ min })}
              error={errors.min}
            />
          )}
        </div>
      )}
      {noteOpen ? (
        <TextArea
          id="session-detail"
          label="Note"
          hint={`At least ${NOTE_MIN} letters.`}
          placeholder="10 × 1 min sprint, 2 min walk"
          value={draft.detail}
          onChange={(e) => update({ detail: e.target.value })}
          error={errors.detail}
        />
      ) : null}
      <div role="alert">
        {failed ? (
          <Notice tone="warning">
            We couldn’t save this. Your entry is still here; please try again. If it keeps failing,
            the day may be over or you may no longer coach this runner.
          </Notice>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="cta" disabled={busy}>
          {busy ? 'Saving…' : noteOpen ? withNote : session ? 'Save' : 'Add session'}
        </Button>
        {noteOpen ? (
          <Button
            key="without"
            variant="ghost"
            onClick={() => {
              update({ detail: withoutNote(draft) })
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
              flushSync(() => {
                update({ detail: '' })
                setNoteOpen(true)
              })
              document.getElementById('session-detail')?.focus()
            }}
          >
            {withNote}
          </Button>
        )}
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        {session ? (
          <Button
            variant="ghost"
            onClick={() => {
              if (window.confirm(`Remove the session on ${day}? It becomes a free day.`)) {
                void run(onRemove)
              }
            }}
          >
            Remove
          </Button>
        ) : null}
      </div>
    </form>
  )
}
