import { useId, useRef, useState, type ReactNode } from 'react'
import { useOutside } from './useOutside'

const NUDGE =
  // Looks 35px, taps like 44.
  'relative flex size-[35px] shrink-0 after:absolute after:-inset-[5px] after:rounded-full items-center justify-center rounded-full border border-control bg-paper text-base font-bold disabled:opacity-40'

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
  picks,
  wheel,
}: {
  /** One tap for a common value, e.g. the distances you usually run. */
  picks?: readonly number[]
  /** Tapping the number opens this (drums for an exact value). Gets a close function. */
  wheel?: (close: () => void) => ReactNode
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
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useOutside(box, open, () => setOpen(false))
  const number = Number(value.replace(',', '.'))
  const set = value.trim() !== '' && Number.isFinite(number)
  const now = set ? number : 0
  // Whole steps only: 0.1 + 0.2 must read 0.3.
  const text = (n: number) => String(Math.round(Math.round(n / step) * step * 10) / 10)
  const shown = set ? `${text(now)} ${unit}` : 'Not set'
  return (
    <div ref={box} className="flex flex-col gap-1" data-invalid={error ? true : undefined}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {wheel ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${label}: ${shown}. Pick exactly`}
            onClick={() => setOpen((o) => !o)}
            className="rounded-md font-display text-lg font-bold tabular-nums underline decoration-dotted underline-offset-4"
          >
            {shown}
          </button>
        ) : (
          <span aria-hidden="true" className="font-display text-lg font-bold tabular-nums">
            {shown}
          </span>
        )}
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
      {picks?.length ? (
        // Equal widths on one row, however many there are.
        <div className="grid max-w-md auto-cols-fr grid-flow-col gap-1 pt-1">
          {picks.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={set && now === v}
              aria-label={`${text(v)} ${unit}`}
              onClick={() => onChange(text(v))}
              className="min-h-9 rounded-full border border-control text-sm font-semibold tabular-nums aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent"
            >
              {text(v)}
            </button>
          ))}
        </div>
      ) : null}
      {open && wheel ? wheel(() => setOpen(false)) : null}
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
