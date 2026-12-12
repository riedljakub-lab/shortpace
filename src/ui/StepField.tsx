import type { KeyboardEvent } from 'react'
import { TextField } from './form'

const NUDGE =
  // Looks 36px, taps like 44.
  'relative after:absolute after:-inset-1 after:rounded-full flex size-9 shrink-0 items-center justify-center rounded-full border border-control bg-paper text-base font-bold hover:bg-accent-soft disabled:opacity-40'

/**
 * A number for a mouse and keyboard: type it, nudge it with − and +, or with the arrow keys. Quick
 * picks fill in a common value in one click. The value stays text, like any field.
 */
export function StepField({
  id,
  label,
  name,
  value,
  onChange,
  step,
  start,
  parse,
  format,
  picks,
  placeholder,
  inputMode = 'decimal',
  hint,
  error,
}: {
  id: string
  label: string
  /** For the buttons: "More distance". */
  name: string
  value: string
  onChange: (value: string) => void
  step: number
  /** Where + starts from an empty field. */
  start: number
  parse: (text: string) => number | null
  format: (n: number) => string
  picks?: readonly { value: number; label: string }[]
  placeholder?: string
  inputMode?: 'decimal' | 'numeric' | 'text'
  hint?: string
  error?: string
}) {
  const now = parse(value)
  const nudge = (by: number) => {
    const next = now === null ? (by > 0 ? start : null) : Math.round((now + by) * 100) / 100
    onChange(next === null || next <= 0 ? '' : format(next))
  }
  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    nudge(e.key === 'ArrowUp' ? step : -step)
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-end gap-2">
        <button
          type="button"
          aria-label={`Less ${name}`}
          disabled={now === null}
          onClick={() => nudge(-step)}
          className={NUDGE}
        >
          −
        </button>
        <div className="min-w-0 flex-1">
          <TextField
            id={id}
            label={label}
            hint={hint}
            error={error}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            inputMode={inputMode}
            autoComplete="off"
            className="min-h-9! w-full py-1! text-center font-semibold tabular-nums"
          />
        </div>
        <button
          type="button"
          aria-label={`More ${name}`}
          onClick={() => nudge(step)}
          className={NUDGE}
        >
          +
        </button>
      </div>
      {picks ? (
        <div className="flex flex-wrap justify-center gap-1">
          {picks.map((p) => (
            <button
              key={p.value}
              type="button"
              aria-pressed={now === p.value}
              onClick={() => onChange(format(p.value))}
              className="min-h-8 rounded-full border border-control px-2 text-sm font-semibold tabular-nums hover:bg-accent-soft aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent"
            >
              {p.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
