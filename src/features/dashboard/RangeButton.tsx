import { useEffect, useRef, useState } from 'react'
import { RANGES, type RangeId } from '../../domain/range'
import { ChevronDownIcon, PlanIcon } from '../../ui/icons'

/**
 * The time range as one button in the app bar, on every size. It opens a small card with a box
 * per range: the chosen one vermilion, the others green. Escape or a tap outside closes it.
 */
export function RangeButton({
  value,
  onChange,
}: {
  value: RangeId
  onChange: (id: RangeId) => void
}) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const chosen = useRef<HTMLButtonElement>(null)
  const current = RANGES.find((r) => r.id === value)

  useEffect(() => {
    if (!open) return
    chosen.current?.focus()
    const outside = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <div ref={wrap} className="relative shrink-0">
      <button
        ref={button}
        type="button"
        aria-label={`Time range: ${current?.name}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="relative flex h-9 items-center gap-1 rounded-full border border-hairline bg-paper px-2.5 text-sm font-semibold shadow-card transition-colors after:absolute after:-inset-y-1 after:inset-x-0 hover:bg-accent-soft"
      >
        <PlanIcon width={16} height={16} aria-hidden="true" />
        {current?.label}
        <ChevronDownIcon
          width={12}
          height={12}
          aria-hidden="true"
          className={`transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open ? (
        <div
          role="group"
          aria-label="Time range"
          className="absolute top-full right-0 z-30 mt-2 grid w-60 grid-cols-4 gap-2 rounded-lg bg-surface p-3 shadow-pop"
        >
          {RANGES.map((r) => {
            const on = r.id === value
            return (
              <button
                key={r.id}
                ref={on ? chosen : undefined}
                type="button"
                aria-label={r.name}
                aria-pressed={on}
                title={r.name}
                onClick={() => {
                  onChange(r.id)
                  setOpen(false)
                  button.current?.focus()
                }}
                className={`flex h-12 items-center justify-center rounded-md text-sm font-bold transition active:scale-95 ${
                  on
                    ? 'bg-cta text-on-cta shadow-cta'
                    : 'bg-accent-soft text-accent hover:bg-heat-1'
                }`}
              >
                {r.label}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
