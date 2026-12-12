import { useState } from 'react'
import { labelOf, runLabel } from '../../config/runTypes'
import { TagIcon } from '../../ui/RunTag'
import { formatShortDate } from '../../domain/dates'
import { formatDuration, formatKm, formatPace, paceFromTime } from '../../domain/pace'
import type { Run } from '../../domain/types'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'

const FIRST = 5

/** The runs themselves when sessions are picked, e.g. every race: newest first. */
export function SessionRuns({
  title,
  icons,
  runs,
  today,
}: {
  title: string
  /** Several kinds: say which one each run was. */
  icons: boolean
  runs: readonly Run[]
  today: string
}) {
  const [all, setAll] = useState(false)
  const sorted = [...runs].sort((a, b) => b.date.localeCompare(a.date))
  const shown = all ? sorted : sorted.slice(0, FIRST)
  return (
    <Card title={title} subtitle={`${runs.length} in this range, newest first`}>
      <ul className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-x-3 divide-y divide-hairline text-sm whitespace-nowrap tabular-nums sm:gap-x-8">
        {shown.map((r) => (
          <li key={r.id} className="col-span-full grid grid-cols-subgrid py-2">
            <span className="flex items-center gap-1.5 text-muted">
              {icons ? (
                <span
                  role="img"
                  aria-label={runLabel(r)}
                  title={runLabel(r)}
                  className="text-danger"
                >
                  <TagIcon id={labelOf(r)} />
                </span>
              ) : null}
              {formatShortDate(r.date).split(' ').slice(1).join(' ')}
              {r.date.slice(0, 4) === today.slice(0, 4) ? '' : ` ${r.date.slice(0, 4)}`}
            </span>
            <span className="text-right font-semibold">{formatKm(r.distanceKm)} km</span>
            <span className="text-right">{formatDuration(r.durationSec)}</span>
            <span className="text-right">
              {formatPace(paceFromTime(r.durationSec, r.distanceKm))} /km
            </span>
          </li>
        ))}
      </ul>
      {runs.length > FIRST ? (
        <Button variant="secondary" size="sm" className="self-start" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${runs.length}`}
        </Button>
      ) : null}
    </Card>
  )
}
