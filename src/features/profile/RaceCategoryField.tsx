import { RadioCards } from '../../ui/form'

/** One answer, two uses: the race category and the avatar's body. */
export function RaceCategoryField({
  value,
  onChange,
  error,
  bare = false,
}: {
  value: 'women' | 'men' | null
  onChange: (value: 'women' | 'men') => void
  error?: string
  /** Sign-up: just the two choices; the group's name is read aloud only. */
  bare?: boolean
}) {
  return (
    <div className="flex flex-col gap-2">
      <RadioCards
        name="sex"
        legend="Race category"
        hideLegend={bare}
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
      {bare ? null : <p className="text-sm text-muted">Sets your age category, like M35 or W40.</p>}
    </div>
  )
}
