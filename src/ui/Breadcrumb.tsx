import { Link } from 'react-router'
import { ChevronRightIcon } from './icons'

export interface Crumb {
  label: string
  /** Left out on the page you're on. */
  to?: string
}

/** "Squad › Lucie › Plan": where you are, and one tap back up. */
export function Breadcrumb({ crumbs }: { crumbs: readonly Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1 text-sm">
        {crumbs.map((c, i) => (
          <li key={c.label} className="flex min-w-0 items-center gap-1">
            {i ? <ChevronRightIcon width={14} height={14} aria-hidden="true" /> : null}
            {c.to ? (
              <Link
                to={c.to}
                className="inline-flex min-h-9 items-center truncate font-semibold text-accent underline-offset-4 hover:underline"
              >
                {c.label}
              </Link>
            ) : (
              <span aria-current="page" className="inline-flex min-h-9 items-center text-muted">
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
