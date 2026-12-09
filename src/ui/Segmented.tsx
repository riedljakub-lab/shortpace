import type { CSSProperties } from 'react'

/**
 * A row of mutually exclusive choices, like a stock app's 1M / 3M / 1Y. Native radio buttons
 * underneath, so arrow keys move between options and screen readers announce "1 of 8".
 */
export function Segmented<T extends string>({
  label,
  name,
  options,
  value,
  onChange,
  wrapAt,
}: {
  /** What is being chosen, read out for the group. */
  label: string
  name: string
  /** `label` is shown; `name`, if given, is read out instead ("3 months" for "3M"). */
  options: readonly { id: T; label: string; name?: string }[]
  value: T
  onChange: (id: T) => void
  /** On phones under 400 px, this many per row, so each button stays at least 44 px wide. */
  wrapAt?: number
}) {
  const columns = (n: number) => `repeat(${n}, minmax(0, 1fr))`
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{label}</legend>
      <div
        data-wrap-at={wrapAt}
        className={`grid border border-hairline bg-paper p-1 shadow-card sm:inline-grid ${
          wrapAt
            ? 'rounded-2xl [grid-template-columns:var(--narrow)] min-[400px]:rounded-full min-[400px]:[grid-template-columns:var(--wide)]'
            : 'rounded-full [grid-template-columns:var(--wide)]'
        }`}
        style={
          {
            '--wide': columns(options.length),
            '--narrow': columns(wrapAt ?? options.length),
          } as CSSProperties
        }
      >
        {options.map((o) => {
          const checked = o.id === value
          return (
            <label
              key={o.id}
              className={`flex min-h-11 cursor-pointer items-center justify-center rounded-full px-1 text-xs font-semibold whitespace-nowrap transition-colors outline-offset-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-highlight sm:px-3.5 sm:text-sm ${
                checked ? 'bg-accent text-on-accent' : 'text-muted hover:bg-canvas hover:text-ink'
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
