import { useEffect, useRef, useState } from 'react'
import { RANGES, type RangeId } from '../../domain/range'
import { labelName, SESSION_LABELS, type LabelId } from '../../config/runTypes'
import { TagIcon } from '../../ui/RunTag'
import { ChevronDownIcon, PlanIcon } from '../../ui/icons'

const BOX = 'flex items-center justify-center rounded-md font-bold transition active:scale-95'
const boxColors = (on: boolean) =>
  on ? 'bg-cta text-on-cta shadow-cta' : 'bg-accent-soft text-accent hover:bg-heat-1'

/**
 * What the dashboard shows, as one button in the app bar, on every size: the time range and which
 * sessions. It opens a small card with a box per choice: the chosen one vermilion, the others
 * green. Escape or a tap outside closes it.
 */
export function RangeButton({
  value,
  onChange,
  session,
  onSession,
}: {
  value: RangeId
  onChange: (id: RangeId) => void
  /** null: every session. */
  session: LabelId | null
  onSession: (id: LabelId | null) => void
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

  function pickSession(id: LabelId | null) {
    onSession(id)
    setOpen(false)
    button.current?.focus()
  }

  return (
    <div ref={wrap} className="relative shrink-0">
      <button
        ref={button}
        type="button"
        aria-label={`Time range: ${current?.name}${session ? `, only ${labelName(session)}` : ''}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="relative flex h-9 items-center gap-1 rounded-full border border-hairline bg-paper px-2.5 text-sm font-semibold shadow-card transition-colors after:absolute after:-inset-y-1 after:inset-x-0 hover:bg-accent-soft"
      >
        {session ? (
          <TagIcon id={session} className="text-danger" />
        ) : (
          <PlanIcon width={16} height={16} aria-hidden="true" />
        )}
        {current?.label}
        <ChevronDownIcon
          width={12}
          height={12}
          aria-hidden="true"
          className={`transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open ? (
        <div className="absolute top-full right-0 z-30 mt-2 flex w-60 flex-col gap-2 rounded-lg bg-surface p-3 shadow-pop">
          <p aria-hidden="true" className="text-xs font-semibold text-muted">
            Time
          </p>
          <div role="group" aria-label="Time range" className="grid grid-cols-4 gap-2">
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
                  className={`${BOX} h-10 text-sm ${boxColors(on)}`}
                >
                  {r.label}
                </button>
              )
            })}
          </div>
          <p aria-hidden="true" className="pt-1 text-xs font-semibold text-muted">
            Sessions
          </p>
          <div role="group" aria-label="Sessions" className="grid grid-cols-3 gap-2">
            <button
              type="button"
              aria-pressed={session === null}
              onClick={() => pickSession(null)}
              className={`${BOX} col-span-3 h-9 text-xs ${boxColors(session === null)}`}
            >
              All sessions
            </button>
            {SESSION_LABELS.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={session === l.id}
                onClick={() => pickSession(l.id)}
                className={`${BOX} h-12 flex-col gap-1 text-xs ${boxColors(session === l.id)}`}
              >
                <TagIcon id={l.id} />
                {l.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
