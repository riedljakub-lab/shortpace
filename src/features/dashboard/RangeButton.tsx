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
 * sessions, as many as you like. It opens a small card with a box per choice: the chosen ones
 * vermilion, the others green. It stays open while you pick; Close, Escape or a tap outside closes it.
 */
export function RangeButton({
  value,
  onChange,
  sessions,
  onSessions,
}: {
  value: RangeId
  onChange: (id: RangeId) => void
  /** Empty: every session. */
  sessions: readonly LabelId[]
  onSessions: (ids: readonly LabelId[]) => void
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

  const toggle = (id: LabelId) =>
    onSessions(sessions.includes(id) ? sessions.filter((s) => s !== id) : [...sessions, id])
  const all = sessions.length === 0

  return (
    <div ref={wrap} className="relative shrink-0">
      <button
        ref={button}
        type="button"
        aria-label={`Time range: ${current?.name}${all ? '' : `, only ${sessions.map(labelName).join(', ')}`}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="relative flex h-9 items-center gap-1 rounded-full border border-hairline bg-paper px-2.5 text-sm font-semibold shadow-card transition-colors after:absolute after:-inset-y-1 after:inset-x-0 hover:bg-accent-soft"
      >
        {/* One session picked: its icon. Several: how many. */}
        {sessions.length > 1 ? (
          <span
            aria-hidden="true"
            className="flex size-4 items-center justify-center rounded-full bg-cta text-[10px] font-bold text-on-cta"
          >
            {sessions.length}
          </span>
        ) : sessions[0] ? (
          <TagIcon id={sessions[0]} className="text-danger" />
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
                  onClick={() => onChange(r.id)}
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
              aria-pressed={all}
              onClick={() => onSessions([])}
              className={`${BOX} col-span-3 h-9 text-xs ${boxColors(all)}`}
            >
              All sessions
            </button>
            {SESSION_LABELS.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={sessions.includes(l.id)}
                onClick={() => toggle(l.id)}
                className={`${BOX} h-12 flex-col gap-1 text-xs ${boxColors(sessions.includes(l.id))}`}
              >
                <TagIcon id={l.id} />
                {l.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              button.current?.focus()
            }}
            className="min-h-9 self-center rounded-md px-4 text-sm font-semibold text-accent underline-offset-4 hover:underline"
          >
            Close
          </button>
        </div>
      ) : null}
    </div>
  )
}
