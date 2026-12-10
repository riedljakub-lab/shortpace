import { useRef, useState } from 'react'
import { PROFILE_LIMITS } from '../config/profileRules'
import { formatPace, parsePace } from '../domain/pace'
import { TextField } from './form'
import { WheelPanel } from './WheelPicker'

const MINUTES = range(
  Math.floor(PROFILE_LIMITS.fastestPaceSecPerKm / 60),
  Math.floor(PROFILE_LIMITS.slowestPaceSecPerKm / 60),
)
const SECONDS = range(0, 59)
const START = 5 * 60 + 30 // where the drums stand while empty: the placeholder's 5:30

function range(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
}

/**
 * A pace as min:sec. Tapping the field opens two drums instead of the phone keyboard; typing with a
 * real keyboard still works.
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
  const box = useRef<HTMLDivElement>(null)
  const shown = parsePace(value) ?? START
  const minutes = Math.floor(shown / 60)
  const seconds = shown % 60
  const set = (m: number, s: number) => onChange(formatPace(m * 60 + s))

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
        onClick={() => setOpen(true)}
        inputMode="none"
        autoComplete="off"
        placeholder="5:30"
        className="max-w-56"
      />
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
