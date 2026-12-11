const WORDS = ['Very easy', 'Easy', 'Steady', 'Hard', 'All-out'] as const

/** Five bars, the first `level` lit: the same meter as on the session tags. */
function Bars({ level }: { level: number }) {
  return (
    <span aria-hidden="true" className="flex h-5 items-end gap-[3px]">
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          style={{ height: `${n * 20}%` }}
          className={`w-1 rounded-full ${n <= level ? 'bg-highlight' : 'bg-current opacity-20'}`}
        />
      ))}
    </span>
  )
}

/** How hard the run felt, 1 to 5, picked as a meter. The word for the one picked shows under it. */
export function EffortPicker({
  value,
  onChange,
  error,
}: {
  /** '1'…'5', or '' until picked. */
  value: string
  onChange: (value: string) => void
  error?: string
}) {
  const picked = Number(value)
  return (
    <fieldset
      className="flex flex-col gap-2"
      data-invalid={error ? true : undefined}
      aria-describedby={error ? 'run-effort-error' : 'run-effort-hint'}
    >
      <legend className="mb-1 text-sm font-semibold">Effort</legend>
      <div className="grid grid-cols-5 gap-1.5 sm:max-w-md">
        {WORDS.map((word, i) => {
          const n = i + 1
          return (
            <label
              key={word}
              className="flex min-h-16 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-control bg-paper px-1 py-2 transition-colors hover:border-ink has-checked:border-accent has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-highlight"
            >
              <input
                type="radio"
                name="run-effort"
                value={String(n)}
                checked={picked === n}
                onChange={() => onChange(String(n))}
                className="sr-only"
              />
              <Bars level={n} />
              <span aria-hidden="true" className="text-sm font-bold tabular-nums">
                {n}
              </span>
              <span className="sr-only">{`Effort ${n} of 5, ${word.toLowerCase()}`}</span>
            </label>
          )
        })}
      </div>
      {error ? (
        <p id="run-effort-error" className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : (
        <p id="run-effort-hint" className="text-sm text-muted">
          {picked ? WORDS[picked - 1] : '1 very easy · 5 all-out'}
        </p>
      )}
    </fieldset>
  )
}
