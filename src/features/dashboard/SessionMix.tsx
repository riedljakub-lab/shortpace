import type { SessionShare } from '../../domain/dashboard'
import { formatKm } from '../../domain/pace'
import { TagIcon } from '../../ui/RunTag'

/** Runs by session: icon and name, a bar for the share of runs, and the numbers. */
export function SessionMix({ data }: { data: readonly SessionShare[] }) {
  const total = data.reduce((sum, s) => sum + s.runs, 0) || 1
  const most = Math.max(...data.map((s) => s.runs), 1)
  return (
    <ul className="flex h-full flex-col justify-center gap-3">
      {data.map((s) => (
        <li key={s.id} className="flex flex-col gap-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <span className="text-highlight">
                <TagIcon id={s.id} size={18} />
              </span>
              {s.name}
            </span>
            <span className="text-right text-sm text-muted tabular-nums">
              <strong className="font-semibold text-ink">
                {Math.round((s.runs / total) * 100)} %
              </strong>{' '}
              · {s.runs} {s.runs === 1 ? 'run' : 'runs'} · {formatKm(s.km)} km
            </span>
          </span>
          <span className="h-2.5 overflow-hidden rounded-full bg-line">
            <span
              className="block h-full rounded-full bg-accent"
              style={{ width: `${Math.max(2, (s.runs / most) * 100)}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  )
}
