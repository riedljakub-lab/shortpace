/** Color choice as real radio buttons. The name is read aloud and shown next to the legend. */
export function Swatches<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
}: {
  name: string
  legend: string
  options: readonly { id: T; name: string; color: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-semibold">
        {legend}{' '}
        <span className="font-normal text-muted" aria-hidden="true">
          {options.find((o) => o.id === value)?.name}
        </span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.id}
            title={o.name}
            className="group relative size-11 cursor-pointer rounded-full border border-control p-1 has-checked:border-3 has-checked:border-accent has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-highlight"
          >
            <input
              type="radio"
              name={name}
              value={o.id}
              checked={value === o.id}
              onChange={() => onChange(o.id)}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className="block size-full rounded-full"
              style={{ backgroundColor: o.color }}
            />
            {/* Shape, not only color, shows the choice. */}
            <span
              aria-hidden="true"
              className="absolute -right-1 -bottom-1 hidden size-5 items-center justify-center rounded-full bg-accent text-xs font-bold text-on-accent group-has-checked:flex"
            >
              ✓
            </span>
            <span className="sr-only">{o.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
