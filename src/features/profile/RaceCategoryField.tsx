import { RadioCards } from '../../ui/form'

/** One answer, two uses: the race category and the avatar's body. */
export function RaceCategoryField({
  value,
  onChange,
  error,
}: {
  value: 'women' | 'men' | null
  onChange: (value: 'women' | 'men') => void
  error?: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <RadioCards
        name="sex"
        legend="Race category"
        options={[
          { value: 'women', label: 'Women' },
          { value: 'men', label: 'Men' },
        ]}
        value={value}
        onChange={onChange}
        error={error}
        className="max-w-sm grid-cols-2"
        compact
      />
      <p className="text-sm text-muted">Sets your runner’s body and your age category.</p>
    </div>
  )
}
