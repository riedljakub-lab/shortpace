import { useRef, useState } from 'react'
import { ageCategory, birthYears } from '../../domain/ageCategory'
import { FieldError } from '../../ui/form'
import { WheelPanel } from '../../ui/WheelPicker'

/** Opens a wheel of years; then shows the race category, read-only. */
export function BirthYearField({
  value,
  sex,
  error,
  onChange,
}: {
  value: number | null
  sex: 'men' | 'women' | null
  error?: string
  onChange: (year: number) => void
}) {
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const thisYear = new Date().getFullYear()
  const years = birthYears(thisYear).reverse() // oldest at the top, like counting up
  const shown = value ?? thisYear - 30 // where the wheel stands while nothing is chosen

  function done() {
    onChange(shown)
    setOpen(false)
    opener.current?.focus()
  }

  return (
    <div className="flex flex-col gap-2" data-invalid={error ? true : undefined}>
      <span id="birthYear-label" className="font-medium">
        Birth year
      </span>
      <button
        ref={opener}
        type="button"
        data-focus-first
        aria-expanded={open}
        aria-labelledby="birthYear-label birthYear-value"
        aria-describedby={error ? 'birthYear-error' : undefined}
        onClick={() => setOpen((o) => !o)}
        className="min-h-11 max-w-56 rounded-lg border border-control bg-canvas px-3 text-left text-base"
      >
        <span id="birthYear-value" className={value ? 'font-semibold tabular-nums' : 'text-muted'}>
          {value ?? 'Choose your birth year'}
        </span>
      </button>
      {open ? (
        <WheelPanel
          onDone={done}
          columns={[{ label: 'Year', values: years, value: shown, onChange }]}
        />
      ) : null}
      {error ? <FieldError id="birthYear-error">{error}</FieldError> : null}
      <p role="status">
        {value && sex ? (
          <>
            Your age category: <strong>{ageCategory(sex, value, thisYear)}</strong>
          </>
        ) : null}
      </p>
    </div>
  )
}
