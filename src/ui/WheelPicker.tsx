import { useEffect, useId, useRef, type KeyboardEvent } from 'react'
import { Button } from './Button'

/** Row height and rows in view: the chosen value sits in the middle one. */
const ROW = 44
const SHOWN = 5

/**
 * One drum of a wheel, like a phone's alarm clock: drag or scroll it, tap a value, or use the arrow
 * keys. A listbox for screen readers.
 */
function Wheel({
  label,
  values,
  value,
  format = String,
  onChange,
  narrow = false,
}: {
  narrow?: boolean
  label: string
  values: readonly number[]
  value: number
  format?: (v: number) => string
  onChange: (v: number) => void
}) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const index = Math.max(0, values.indexOf(value))

  // Keys, taps and the first show move the drum; a drag has already moved it.
  useEffect(() => {
    const el = box.current
    if (el && Math.round(el.scrollTop / ROW) !== index) el.scrollTop = index * ROW
  }, [index])

  const pick = (i: number) => {
    const next = values[Math.min(values.length - 1, Math.max(0, i))]
    if (next !== undefined && next !== value) onChange(next)
  }

  function onKeyDown(e: KeyboardEvent) {
    const to = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      PageDown: index + 10,
      PageUp: index - 10,
      Home: 0,
      End: values.length - 1,
    }[e.key]
    if (to === undefined) return
    e.preventDefault()
    pick(to)
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <span aria-hidden="true" className="text-xs font-semibold text-muted uppercase">
        {label}
      </span>
      <div
        ref={box}
        role="listbox"
        aria-label={label}
        aria-activedescendant={`${id}-${value}`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onScroll={(e) => pick(Math.round(e.currentTarget.scrollTop / ROW))}
        style={{ height: ROW * SHOWN, paddingBlock: ROW * Math.floor(SHOWN / 2) }}
        className={`${narrow ? 'w-20' : 'w-24'} snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-lg border border-hairline bg-paper text-center [scrollbar-width:none]`}
      >
        {values.map((v) => (
          // The listbox takes the keys; this is the tap.
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events
          <div
            key={v}
            id={`${id}-${v}`}
            role="option"
            tabIndex={-1}
            aria-selected={v === value}
            onClick={() => pick(values.indexOf(v))}
            style={{ height: ROW }}
            className="flex cursor-pointer snap-center items-center justify-center text-xl text-muted tabular-nums aria-selected:bg-accent-soft aria-selected:text-2xl aria-selected:font-bold aria-selected:text-ink"
          >
            {format(v)}
          </div>
        ))}
      </div>
    </div>
  )
}

export interface WheelColumn {
  label: string
  values: readonly number[]
  value: number
  format?: (v: number) => string
  onChange: (v: number) => void
}

/** The drums and a Done button, shown under the field that opened them. */
export function WheelPanel({ columns, onDone }: { columns: WheelColumn[]; onDone: () => void }) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    panel.current?.scrollIntoView?.({ block: 'nearest' })
  }, [])
  return (
    // Escape from any drum closes the panel.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      ref={panel}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onDone()
      }}
      className="flex max-w-xs flex-col items-center gap-3 rounded-xl border border-hairline bg-surface p-4 shadow-card"
    >
      <div className={`flex ${columns.length > 2 ? 'gap-2' : 'gap-4'}`}>
        {columns.map((c) => (
          <Wheel key={c.label} {...c} narrow={columns.length > 2} />
        ))}
      </div>
      <Button variant="secondary" onClick={onDone}>
        Done
      </Button>
    </div>
  )
}
