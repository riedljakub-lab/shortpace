import type { CSSProperties } from 'react'

/**
 * A row of mutually exclusive choices, like a stock app's 1M / 3M / 1Y. Native radio buttons
 * underneath, so arrow keys move between options and screen readers announce "1 of 8".
 * Always one row.
 * `size="sm"` is the quiet secondary version, for a choice inside a card (Week / Month / Year).
 */
export function Segmented<T extends string>({
  label,
  name,
  options,
  value,
  onChange,
  size = 'md',
}: {
  /** What is being chosen, read out for the group. */
  label: string
  name: string
  /** `label` is shown; `name`, if given, is read out instead ("3 months" for "3M"). */
  options: readonly { id: T; label: string; name?: string }[]
  value: T
  onChange: (id: T) => void
  size?: 'md' | 'sm'
}) {
  const columns = (n: number) => `repeat(${n}, minmax(0, 1fr))`
  const sm = size === 'sm'
  const cell = `flex cursor-pointer items-center justify-center rounded-full whitespace-nowrap transition-colors ${
    sm ? 'min-h-8 px-3 text-xs font-semibold' : 'min-h-11 px-1 text-sm font-semibold sm:px-3.5'
  }`
  const on = sm
    ? 'bg-surface text-ink shadow-card ring-1 ring-hairline'
    : 'bg-accent text-on-accent'
  const off = sm ? 'text-muted hover:text-ink' : 'text-muted hover:bg-canvas hover:text-ink'
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{label}</legend>
      <div
        className={
          sm
            ? 'inline-grid rounded-full bg-canvas p-0.5 [grid-template-columns:var(--wide)]'
            : 'inline-grid rounded-full border border-hairline bg-paper p-1 shadow-card [grid-template-columns:var(--wide)]'
        }
        style={{ '--wide': columns(options.length) } as CSSProperties}
      >
        {options.map((o) => {
          const checked = o.id === value
          return (
            <label
              key={o.id}
              className={`${cell} outline-offset-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-highlight ${
                checked ? on : off
              }`}
            >
              <input
                type="radio"
                name={name}
                value={o.id}
                checked={checked}
                onChange={() => onChange(o.id)}
                aria-label={o.name ?? o.label}
                className="sr-only"
              />
              <span aria-hidden={o.name ? true : undefined}>{o.label}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
