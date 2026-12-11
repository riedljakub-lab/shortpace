import { heatmapWeeks } from '../domain/heatmap'
import { formatShortDate } from '../domain/dates'
import type { Run } from '../domain/types'

const FILL = ['bg-heat-0', 'bg-heat-1', 'bg-heat-2', 'bg-heat-3', 'bg-heat-4'] as const

/**
 * The last weeks as a grid of days, one column per week: darker is more running. Light panel, so
 * it also reads inside the dark hero card.
 */
export function Heatmap({ runs, today }: { runs: readonly Run[]; today: string }) {
  const weeks = heatmapWeeks(runs, today)
  const ran = weeks.flat().filter((d) => d.level > 0).length
  return (
    <figure className="flex max-w-md flex-col gap-2 rounded-lg bg-canvas p-3 text-ink">
      <figcaption className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">
        Last {weeks.length} weeks · {ran} {ran === 1 ? 'day' : 'days'} with a run
      </figcaption>
      <div
        role="img"
        aria-label={`Running days in the last ${weeks.length} weeks: ${ran}`}
        className="grid grid-flow-col grid-rows-7 gap-1"
        style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}
      >
        {weeks.flat().map((d) => (
          <span
            key={d.date}
            title={formatShortDate(d.date)}
            className={`aspect-square rounded-[4px] ${
              d.future ? 'ring-1 ring-line ring-inset' : FILL[d.level]
            } ${d.date === today ? 'ring-2 ring-highlight' : ''}`}
          />
        ))}
      </div>
      <div aria-hidden="true" className="flex items-center justify-end gap-1 text-xs text-muted">
        Less
        {FILL.map((c) => (
          <span key={c} className={`size-2.5 rounded-[3px] ${c}`} />
        ))}
        More
      </div>
    </figure>
  )
}
