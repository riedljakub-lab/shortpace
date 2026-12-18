import { TextField } from '../../ui/form'

export type EffortKey = 'hrMin' | 'hrMax' | 'upM'

/**
 * Heart-rate range and climb, two to a row also on phones. Goes inside a two-column grid; used by
 * the template editor and the coach's day.
 */
export function EffortFields({
  idPrefix,
  values,
  errors,
  onChange,
}: {
  idPrefix: string
  values: Record<EffortKey, string>
  errors: Partial<Record<EffortKey, string>>
  onChange: (patch: Partial<Record<EffortKey, string>>) => void
}) {
  const number = (key: EffortKey, label: string) => (
    <TextField
      id={`${idPrefix}-${key}`}
      label={label}
      inputMode="numeric"
      value={values[key]}
      onChange={(e) => onChange({ [key]: e.target.value })}
      error={errors[key]}
      className="w-full"
    />
  )
  return (
    <>
      <fieldset className="col-span-2 grid grid-cols-2 items-start gap-x-3 gap-y-1">
        <legend className="mb-1 text-sm font-semibold">Heart rate (bpm)</legend>
        {number('hrMin', 'From')}
        {number('hrMax', 'To')}
      </fieldset>
      {number('upM', 'Climb (m)')}
    </>
  )
}
