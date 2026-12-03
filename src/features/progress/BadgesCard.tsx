import type { BadgeView } from '../../domain/badges'

function Medal({ earned }: { earned: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`size-8 shrink-0 ${earned ? 'text-highlight' : 'text-control'}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M8 2h8l-2 6h-4Z" />
      <circle cx="12" cy="15" r="6" fill={earned ? 'currentColor' : 'none'} />
    </svg>
  )
}

/** Earned first, then what the rest still need. They bring no XP or coins. */
export function BadgesCard({ badges }: { badges: BadgeView[] }) {
  const sorted = [...badges.filter((b) => b.earned), ...badges.filter((b) => !b.earned)]
  const earned = badges.filter((b) => b.earned).length
  return (
    <section
      aria-labelledby="badges-heading"
      className="flex flex-col gap-4 rounded-xl border border-hairline bg-surface shadow-card p-5"
    >
      <div>
        <h2 id="badges-heading" className="text-xl font-bold">
          Badges{' '}
          <span className="font-normal text-muted">
            ({earned} of {badges.length})
          </span>
        </h2>
        <p className="text-sm text-muted">Yours to keep. They earn no XP or coins.</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {sorted.map((b) => (
          <li
            key={b.id}
            className={`flex min-w-0 items-start gap-3 rounded-lg p-3 ${b.earned ? 'bg-accent-soft' : 'border border-dashed border-line'}`}
          >
            <Medal earned={b.earned} />
            <span className="min-w-0">
              <span className={`block font-semibold ${b.earned ? '' : 'text-muted'}`}>
                {b.name}
                <span className="sr-only">{b.earned ? ', earned' : ', not yet'}</span>
              </span>
              <span className="block text-sm text-muted">
                {b.about}
                {b.earned ? '' : ` ${b.progress}.`}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
