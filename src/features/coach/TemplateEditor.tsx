import { useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import {
  draftToTemplate,
  hasAnyTarget,
  hasTargets,
  templateDraft,
  validateTemplate,
  type SessionTemplate,
  type TemplateDraft,
  type TemplateEdit,
  type TemplateErrors,
} from '../../domain/template'
import { Button } from '../../ui/Button'
import { TextArea, TextField } from '../../ui/form'
import { Notice } from '../../ui/Notice'
import { RunTagPicker } from '../../ui/RunTag'
import { TAG_IDS } from './sessionDraft'

/** Adds a template, or changes one. The numbers stay folded away until the coach wants them. */
export function TemplateEditor({
  template,
  onSave,
  onRemove,
  onCancel,
}: {
  /** null = a new one. */
  template: SessionTemplate | null
  onSave: (template: TemplateEdit) => Promise<boolean>
  onRemove?: () => Promise<boolean>
  onCancel: () => void
}) {
  const [draft, setDraft] = useState(() => templateDraft(template))
  const [errors, setErrors] = useState<TemplateErrors>({})
  const [targetsOpen, setTargetsOpen] = useState(() => hasAnyTarget(draft))
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const working = useRef(false)
  const form = useRef<HTMLFormElement>(null)
  const name = template ? `Edit ${template.title}` : 'New template'

  function update(patch: Partial<TemplateDraft>) {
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
    const found = validateTemplate(draft)
    if (Object.keys(found).length) {
      flushSync(() => {
        setErrors(found)
        if (found.km || found.min || found.hrMin || found.hrMax || found.upM) setTargetsOpen(true)
      })
      const first = form.current?.querySelector('[data-invalid] input, [data-invalid] textarea')
      if (first instanceof HTMLElement) first.focus()
      return
    }
    void run(() => onSave(draftToTemplate(draft)))
  }

  const number = (key: 'km' | 'min' | 'hrMin' | 'hrMax' | 'upM', label: string) => (
    <TextField
      id={`template-${key}`}
      label={label}
      inputMode={key === 'km' ? 'decimal' : 'numeric'}
      value={draft[key]}
      onChange={(e) => update({ [key]: e.target.value })}
      error={errors[key]}
      className="w-full"
    />
  )

  return (
    <form
      ref={form}
      aria-label={name}
      onSubmit={handleSubmit}
      noValidate
      inert={busy}
      className="flex flex-col gap-4 rounded-xl bg-canvas p-4"
    >
      <RunTagPicker
        label="Category"
        name="template-tag"
        options={TAG_IDS}
        value={draft.tag}
        onChange={(tag) => update({ tag })}
      />
      <TextField
        id="template-title"
        label="Name"
        placeholder="10 × 400 m"
        value={draft.title}
        onChange={(e) => update({ title: e.target.value })}
        error={errors.title}
        className="max-w-md"
      />
      <TextArea
        id="template-detail"
        label="Note for the runner"
        placeholder="Warm up 15 min, 10 × 400 m with 200 m jog, cool down 10 min"
        value={draft.detail}
        onChange={(e) => update({ detail: e.target.value })}
        error={errors.detail}
      />
      {!hasTargets(draft.tag) ? null : targetsOpen ? (
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-2 text-sm font-semibold">Targets, all optional</legend>
          {/* Two to a row, also on phones: each number is short. */}
          <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4 sm:max-w-md">
            {number('km', 'Distance (km)')}
            {number('min', 'Time (min)')}
            <fieldset className="col-span-2 grid grid-cols-2 items-start gap-x-3 gap-y-1">
              <legend className="mb-1 text-sm font-semibold">Heart rate (bpm)</legend>
              {number('hrMin', 'From')}
              {number('hrMax', 'To')}
            </fieldset>
            {number('upM', 'Climb (m)')}
          </div>
        </fieldset>
      ) : (
        <div>
          <Button
            variant="ghost"
            onClick={() => {
              flushSync(() => setTargetsOpen(true))
              document.getElementById('template-km')?.focus()
            }}
          >
            Add targets: distance, time, heart rate, climb
          </Button>
        </div>
      )}
      <div role="alert">
        {failed ? (
          <Notice tone="warning">
            We couldn’t save this. Your entry is still here; please try again.
          </Notice>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="cta" disabled={busy}>
          {busy ? 'Saving…' : template ? 'Save' : 'Add template'}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        {onRemove && template ? (
          <Button
            variant="ghost"
            onClick={() => {
              if (
                window.confirm(
                  `Delete the template “${template.title}”? Plans already made keep their sessions.`,
                )
              ) {
                void run(onRemove)
              }
            }}
          >
            Delete
          </Button>
        ) : null}
      </div>
    </form>
  )
}
