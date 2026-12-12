import { useRef, useState } from 'react'
import { formatDuration, parseDuration } from '../domain/pace'
import { TextField } from './form'
import { useOutside } from './useOutside'
import { WheelPanel } from './WheelPicker'

const upTo = (n: number) => Array.from({ length: n }, (_, i) => i)
const HOURS = upTo(24)
const SIXTY = upTo(60)
/** Where the drums start when there is no time yet. */
const START = '30:00'
const two = (n: number) => String(n).padStart(2, '0')

/** A run's time on a touch screen: tapping the field opens clock drums instead of the keyboard. */
export function DurationField({
  value,
  onChange,
  seconds = true,
  ...field
}: {
  /** false for a plan: whole minutes, set with the drums only. */
  seconds?: boolean
  id: string
  label: string
  error?: string
  value: string
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useOutside(box, open, () => setOpen(false))
  const total = parseDuration(value) ?? 0
  const [h, m, s] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60]
  // All drums at zero is no time yet, not a time of 0:00.
  const set = (hours: number, min: number, sec: number) => {
    const next = hours * 3600 + min * 60 + sec
    onChange(next ? formatDuration(next) : '')
  }

  return (
    <div ref={box} className="flex flex-col gap-3">
      <TextField
        {...field}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={() => {
          setOpen(true)
          if (!value.trim()) onChange(START)
        }}
        readOnly={!seconds}
        inputMode="none"
        autoComplete="off"
        placeholder="47:00"
        className="min-h-9! w-full py-1!"
      />
      {open ? (
        <WheelPanel
          onDone={() => {
            setOpen(false)
            box.current?.querySelector('input')?.focus()
          }}
          columns={[
            { label: 'Hours', values: HOURS, value: h, onChange: (v) => set(v, m, s) },
            {
              label: 'Minutes',
              values: SIXTY,
              value: m,
              format: two,
              onChange: (v) => set(h, v, s),
            },
            ...(seconds
              ? [
                  {
                    label: 'Seconds',
                    values: SIXTY,
                    value: s,
                    format: two,
                    onChange: (v: number) => set(h, m, v),
                  },
                ]
              : []),
          ]}
        />
      ) : null}
    </div>
  )
}
