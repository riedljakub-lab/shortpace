import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import type { SessionEdit } from '../../data/coachDesk'
import type { PlannedSession } from '../../domain/plan'
import { Button } from '../../ui/Button'
import { SelectField, TextArea, TextField } from '../../ui/form'
import { Notice } from '../../ui/Notice'
import {
  draftToSession,
  KINDS,
  sessionDraft,
  validateSession,
  withKind,
  type SessionDraft,
  type SessionErrors,
} from './sessionDraft'
import type { SessionKind } from '../../domain/plan'

export function SessionEditor({
  day,
  session,
  onSave,
  onRemove,
  onCancel,
}: {
  /** "Tue 1 Dec", for the labels. */
  day: string
  /** null = a free day: the coach adds one. */
  session: PlannedSession | null
  onSave: (session: SessionEdit) => Promise<boolean>
  onRemove: () => Promise<boolean>
  onCancel: () => void
}) {
  const [original] = useState(() => sessionDraft(session))
  const [draft, setDraft] = useState(original)
  const [errors, setErrors] = useState<SessionErrors>({})
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const working = useRef(false)
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => form.current?.querySelector('select')?.focus(), [])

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
    if (Object.keys(found).length) {
      flushSync(() => setErrors(found))
      const first = form.current?.querySelector('[data-invalid] input, [data-invalid] textarea')
      if (first instanceof HTMLElement) first.focus()
      return
    }
    void run(() => onSave(draftToSession(draft)))
  }

  return (
    <form
      ref={form}
      aria-label={`Edit ${day}`}
      onSubmit={handleSubmit}
      noValidate
      inert={busy}
      className="mt-3 flex flex-col gap-4 rounded-xl bg-canvas p-4"
    >
      <SelectField
        id="session-kind"
        label="Type"
        value={draft.kind}
        onChange={(e) => {
          setDraft(withKind(draft, e.target.value as SessionKind, original))
          setErrors({})
          setFailed(false)
        }}
      >
        {KINDS.map((k) => (
          <option key={k.id} value={k.id}>
            {k.label}
          </option>
        ))}
      </SelectField>
      <TextField
        id="session-title"
        label="Title"
        value={draft.title}
        onChange={(e) => update({ title: e.target.value })}
        error={errors.title}
        className="max-w-md"
      />
      {draft.kind === 'rest' ? null : (
        <div className="flex flex-wrap gap-4">
          <TextField
            id="session-km"
            label="Distance (km)"
            inputMode="decimal"
            autoComplete="off"
            value={draft.km}
            onChange={(e) => update({ km: e.target.value })}
            error={errors.km}
            className="max-w-32"
          />
          <TextField
            id="session-min"
            label="Time (min)"
            inputMode="numeric"
            autoComplete="off"
            value={draft.min}
            onChange={(e) => update({ min: e.target.value })}
            error={errors.min}
            className="max-w-32"
          />
        </div>
      )}
      <TextArea
        id="session-detail"
        label="Description"
        value={draft.detail}
        onChange={(e) => update({ detail: e.target.value })}
        error={errors.detail}
      />
      <div role="alert">
        {failed ? (
          <Notice tone="warning">
            We couldn’t save this. Your entry is still here; please try again. If it keeps failing,
            the day may be over or you may no longer coach this runner.
          </Notice>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : session ? 'Save' : 'Add session'}
        </Button>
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
