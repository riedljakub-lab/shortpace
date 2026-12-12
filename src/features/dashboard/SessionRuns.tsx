import { useState } from 'react'
import { formatShortDate } from '../../domain/dates'
import { formatDuration, formatKm, formatPace, paceFromTime } from '../../domain/pace'
import type { Run } from '../../domain/types'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'

const FIRST = 5

/** The runs themselves when one kind of session is picked, e.g. every race: newest first. */
export function SessionRuns({
  name,
  runs,
  today,
}: {
  name: string
  runs: readonly Run[]
  today: string
}) {
  const [all, setAll] = useState(false)
  const sorted = [...runs].sort((a, b) => b.date.localeCompare(a.date))
  const shown = all ? sorted : sorted.slice(0, FIRST)
  return (
    <Card title={`${name} runs`} subtitle={`${runs.length} in this range, newest first`}>
      <ul className="flex flex-col divide-y divide-hairline text-sm tabular-nums">
        {shown.map((r) => (
          <li key={r.id} className="grid grid-cols-[1.4fr_1fr_1fr_1.2fr] gap-2 py-2">
            <span className="text-muted">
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
