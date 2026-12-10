import { useRef, useState } from 'react'
import { PROFILE_LIMITS } from '../config/profileRules'
import { formatPace, parsePace } from '../domain/pace'
import { TextField } from './form'
import { WheelPanel } from './WheelPicker'
import { Button } from './Button'
import { isTouch } from './touch'

const MINUTES = range(
  Math.floor(PROFILE_LIMITS.fastestPaceSecPerKm / 60),
  Math.floor(PROFILE_LIMITS.slowestPaceSecPerKm / 60),
)
const SECONDS = range(0, 59)
const START = 5 * 60 + 30 // where drums and buttons start while empty: the placeholder's 5:30
const STEP_S = 5

function range(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
}

/**
 * A pace as min:sec. On a touch screen, tapping the field opens two drums instead of the phone
 * keyboard. With a mouse it is typed, or nudged with the two buttons.
 */
export function PaceField({
  value,
  onChange,
  ...field
}: {
  id: string
  label: string
  hint?: string
  error?: string
  value: string
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const touch = isTouch()
  const box = useRef<HTMLDivElement>(null)
  const shown = parsePace(value) ?? START
  const minutes = Math.floor(shown / 60)
  const seconds = shown % 60
  const set = (m: number, s: number) => onChange(formatPace(m * 60 + s))

  /** An empty field starts at 5:30; after that each press moves five seconds. */
  function nudge(by: number) {
    const { fastestPaceSecPerKm: fastest, slowestPaceSecPerKm: slowest } = PROFILE_LIMITS
    const next = parsePace(value) === null ? START : shown + by
    onChange(formatPace(Math.min(slowest, Math.max(fastest, next))))
  }

  function done() {
    set(minutes, seconds)
    setOpen(false)
    box.current?.querySelector('input')?.focus()
  }

  return (
    <div ref={box} className="flex flex-col gap-3">
      <TextField
        {...field}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={() => setOpen(touch)}
        inputMode={touch ? 'none' : 'text'}
        autoComplete="off"
        placeholder="5:30"
        className="max-w-56"
      />
      {touch ? null : (
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={() => nudge(-STEP_S)}>
            {STEP_S} s faster
          </Button>
          <Button type="button" variant="secondary" onClick={() => nudge(STEP_S)}>
            {STEP_S} s slower
          </Button>
        </div>
      )}
      {open ? (
        <WheelPanel
          onDone={done}
          columns={[
            {
              label: 'Minutes',
              values: MINUTES,
              value: minutes,
              onChange: (m) => set(m, seconds),
            },
            {
              label: 'Seconds',
              values: SECONDS,
              value: seconds,
              format: (s) => String(s).padStart(2, '0'),
              onChange: (s) => set(minutes, s),
            },
          ]}
        />
      ) : null}
    </div>
  )
}
