import { parseKm } from '../domain/pace'
import { Slider } from './Slider'
import { StepField } from './StepField'
import { isTouch } from './touch'
import { WheelPanel } from './WheelPicker'

const upTo = (n: number) => Array.from({ length: n }, (_, i) => i)
const KM_WHEEL = upTo(51)
const TENTHS = upTo(10)

/** Kilometres: a slider and drums for a finger, a field with − and + for a mouse and keyboard. */
export function DistanceField({
  picks,
  value,
  onChange,
  ...field
}: {
  id: string
  /** Common distances, one tap away. */
  picks: readonly number[]
  value: string
  onChange: (km: string) => void
  error?: string
}) {
  if (!isTouch()) {
    return (
      <StepField
        {...field}
        label="Distance (km)"
        name="distance"
        placeholder="8.5"
        step={0.1}
        start={5}
        parse={parseKm}
        format={String}
        picks={picks.map((v) => ({ value: v, label: String(v) }))}
        value={value}
        onChange={onChange}
      />
    )
  }
  // Drums like the time: whole km and tenths.
  const km = parseKm(value) ?? 0
  const [whole, tenth] = [Math.floor(km), Math.round((km % 1) * 10) % 10]
  const set = (w: number, t: number) => onChange(w || t ? String((w * 10 + t) / 10) : '')
  return (
    <Slider
      {...field}
      label="Distance"
      unit="km"
      max={50}
      step={0.1}
      picks={picks}
      value={value}
      onChange={onChange}
      wheel={(close) => (
        <WheelPanel
          onDone={close}
          columns={[
            { label: 'Km', values: KM_WHEEL, value: whole, onChange: (w) => set(w, tenth) },
            {
              label: 'Tenths',
              values: TENTHS,
              value: tenth,
              format: (t) => `.${t}`,
              onChange: (t) => set(whole, t),
            },
          ]}
        />
      )}
    />
  )
}
