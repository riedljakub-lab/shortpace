import { effortOf5, labelOf } from '../../config/runTypes'
import { RunTag } from '../../ui/RunTag'
import { formatShortDate } from '../../domain/dates'
import { formatDuration, formatKm, formatPace, paceFromTime } from '../../domain/pace'
import { intensityLabel, intensityOf } from '../../domain/intensity'
import type { Run } from '../../domain/types'
import { Button } from '../../ui/Button'

export function RunList({
  runs,
  maxHr = null,
  showHeartRate = true,
  spikeRunIds = new Set(),
  onDelete,
}: {
  runs: Run[]
  /** Your max heart rate; null = no intensity shown. */
  maxHr?: number | null
  /** false in accounts: no beats are shown (none are kept). */
  showHeartRate?: boolean
  /** Runs that were more than 10% longer than the longest run of the 30 days before. */
  spikeRunIds?: ReadonlySet<string>
  onDelete: (run: Run) => void
}) {
  if (runs.length === 0) {
    return <p className="text-muted">No runs yet. Log your first one above.</p>
  }

  return (
    <ul aria-label="Your runs" className="flex flex-col gap-3">
      {runs.map((run) => {
        const when = formatShortDate(run.date)
        const km = formatKm(run.distanceKm)
        const intensity = maxHr === null ? null : intensityOf(run, maxHr)
        const details = [
          intensity ? `Intensity ${intensityLabel(intensity)}` : null,
          `Effort ${effortOf5(run.effort)}/5`,
          run.elevationGainM !== undefined ? `${run.elevationGainM} m up` : null,
          showHeartRate && run.avgHeartRate ? `${run.avgHeartRate} bpm` : null,
          showHeartRate && run.maxHeartRate ? `max ${run.maxHeartRate} bpm` : null,
          run.splitsSecPerKm?.length ? `${run.splitsSecPerKm.length} km splits` : null,
          run.source === 'garmin' ? 'Imported' : null,
        ].filter(Boolean)

        return (
          <li
            key={run.id}
            className="flex items-start justify-between gap-4 rounded-lg border border-hairline bg-paper p-4"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-sm text-muted">
                {when} <RunTag id={labelOf(run)} className="ml-1" />
              </p>
              {/* Each value stays on one line; the row wraps between values on small phones. */}
              <p className="flex flex-wrap gap-x-2 text-lg font-semibold tabular-nums">
                <span className="whitespace-nowrap">{km} km</span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">{formatDuration(run.durationSec)}</span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">
                  {formatPace(paceFromTime(run.durationSec, run.distanceKm))} /km
                </span>
              </p>
              <p className="text-sm text-muted">
                {details.join(' · ')}
                {spikeRunIds.has(run.id) ? (
                  <span className="font-semibold text-danger"> · Big jump</span>
                ) : null}
              </p>
              {run.notes ? <p className="text-sm wrap-anywhere">{run.notes}</p> : null}
            </div>
            <Button
              variant="ghost"
              className="shrink-0 px-2"
              onClick={() => onDelete(run)}
              aria-label={`Delete run: ${when}, ${km} km`}
            >
              Delete
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
