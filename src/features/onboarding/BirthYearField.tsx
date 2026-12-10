import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ageCategory, birthYears } from '../../domain/ageCategory'
import { FieldError } from '../../ui/form'
import { WheelPanel } from '../../ui/WheelPicker'
import { isTouch } from '../../ui/touch'

/** Opens a wheel of years on a touch screen, a grid for a mouse; then shows the race category. */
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
  const grid = useRef<HTMLDivElement>(null)
  const touch = isTouch()
  const thisYear = new Date().getFullYear()
  const years = birthYears(thisYear).reverse() // oldest at the top, like counting up
  const shown = value ?? thisYear - 30 // where the wheel stands while nothing is chosen

  useEffect(() => {
    if (!open || touch) return
    const target =
      grid.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ??
      grid.current?.querySelector('button')
    target?.focus()
  }, [open, touch])

  function close() {
    setOpen(false)
    opener.current?.focus()
  }

  /** Arrow keys move in the grid, so the keyboard doesn't need 70 Tab presses. */
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') return close()
    const buttons = [...(grid.current?.querySelectorAll('button') ?? [])]
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 }[e.key]
    if (step === undefined) return
    e.preventDefault()
    buttons[buttons.indexOf(document.activeElement as HTMLButtonElement) + step]?.focus()
  }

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
      {open && touch ? (
        <WheelPanel
          onDone={done}
          columns={[{ label: 'Year', values: years, value: shown, onChange }]}
        />
      ) : null}
      {open && !touch ? (
        // The arrow keys of the year buttons inside bubble up to this group.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <div
          ref={grid}
          role="group"
          aria-label="Birth year"
          onKeyDown={onKeyDown}
          className="grid max-h-72 max-w-md grid-cols-5 gap-2 overflow-y-auto rounded-lg border border-hairline bg-paper bg-surface p-3"
        >
          {[...years].reverse().map((year) => (
            <button
              key={year}
              type="button"
              aria-pressed={year === value}
              onClick={() => {
                onChange(year)
                close()
              }}
              className="min-h-11 rounded-lg border border-control bg-canvas font-medium tabular-nums hover:bg-accent-soft aria-pressed:bg-accent aria-pressed:text-on-accent"
            >
              {year}
            </button>
          ))}
        </div>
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
