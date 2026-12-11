import { useId } from 'react'

const NUDGE =
  'flex size-11 shrink-0 items-center justify-center rounded-full border border-control bg-paper text-xl font-bold disabled:opacity-40'

/**
 * A number set with a finger: drag the slider, or step it with − and +. The value is text, like
 * the field it stands in for; '' means not set, and − below zero goes back to it.
 */
export function Slider({
  id,
  label,
  value,
  unit,
  max,
  step,
  hint,
  error,
  onChange,
}: {
  id: string
  label: string
  value: string
  unit: string
  /** Where the slider ends; + can go on past it, up to `limit` of the form's own check. */
  max: number
  step: number
  hint?: string
  error?: string
  onChange: (value: string) => void
}) {
  const auto = useId()
  const number = Number(value.replace(',', '.'))
  const set = value.trim() !== '' && Number.isFinite(number)
  const now = set ? number : 0
  // Whole steps only: 0.1 + 0.2 must read 0.3.
  const text = (n: number) => String(Math.round(Math.round(n / step) * step * 10) / 10)
  const shown = set ? `${text(now)} ${unit}` : 'Not set'
  return (
    <div className="flex flex-col gap-1" data-invalid={error ? true : undefined}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        <span aria-hidden="true" className="font-display text-2xl font-bold tabular-nums">
          {shown}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={`Less ${label.toLowerCase()}`}
          disabled={!set}
          onClick={() => onChange(now - step < 0 ? '' : text(now - step))}
          className={NUDGE}
        >
          −
        </button>
        <input
          id={id}
          type="range"
          min={0}
          max={max}
          step={step}
          value={Math.min(now, max)}
          aria-valuetext={shown}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${auto}-error` : hint ? `${auto}-hint` : undefined}
          onChange={(e) => onChange(text(Number(e.target.value)))}
          className="h-11 min-w-0 flex-1 cursor-pointer accent-accent"
        />
        <button
          type="button"
          aria-label={`More ${label.toLowerCase()}`}
          onClick={() => onChange(text(now + step))}
          className={NUDGE}
        >
          +
        </button>
      </div>
      {error ? (
        <p id={`${auto}-error`} className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${auto}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
