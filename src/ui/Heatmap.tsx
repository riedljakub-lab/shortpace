import type { ReactNode } from 'react'
import { SESSION_LABELS } from '../config/runTypes'
import { formatShortDate } from '../domain/dates'
import type { HeatDay, HeatValue } from '../domain/heatmap'
import { Card } from './Card'
import { PlanIcon } from './icons'
import { TagIcon } from './RunTag'

const FILL = ['bg-heat-0', 'bg-heat-1', 'bg-heat-2', 'bg-heat-3', 'bg-heat-4'] as const
const MISSED = 'bg-highlight-soft ring-2 ring-highlight ring-inset'
/** Drawn inside, so today is no bigger than the rest. Dashed: still open, unlike a missed day. */
const TODAY = 'outline-2 -outline-offset-2 outline-dashed outline-highlight'
/** The icon has to stand out on every shade: dark on the light ones, light on the dark ones. */
const ICON_ON = ['', 'text-accent', 'text-accent', 'text-on-accent', 'text-on-accent'] as const
const NAME = Object.fromEntries(SESSION_LABELS.map((l) => [l.id, l.name])) as Record<string, string>

const fill = (value: HeatValue) =>
  value === 'm' ? MISSED : value === 'f' ? 'ring-1 ring-line ring-inset' : FILL[value]

const monthOf = (date: string) => formatShortDate(date).split(' ')[2] as string

/** A label over each column where a new month begins. */
function months(weeks: readonly HeatDay[][]) {
  const starts = weeks.flatMap((week, col) => {
    const label = monthOf(week[0]?.date as string)
    const before = weeks[col - 1]?.[0]?.date
    return col === 0 || monthOf(before as string) !== label ? [{ col, label }] : []
  })
  // A first month with only a column or two would overlap the next label.
  return starts[1] && starts[1].col < 3 ? starts.slice(1) : starts
}

/**
 * The design's heatmap: one column per week, Monday to Sunday down. Darker green is more running,
 * the icon says what kind; only vermilion marks a problem (a missed session) or today.
 */
export function Heatmap({
  weeks,
  today,
  subtitle,
  icons = true,
  missedLabel = 'Missed',
  below,
  footer,
}: {
  /** Under the map, on every size. */
  below?: ReactNode
  /** Desktops only: fills the room the card has next to a tall neighbour. */
  footer?: ReactNode
  weeks: readonly HeatDay[][]
  today: string
  subtitle: string
  /** One runner: what was run, as icons. A squad is colour only. */
  icons?: boolean
  /** What vermilion means here. */
  missedLabel?: string
}) {
  const days = weeks.flat()
  const ran = days.filter((d) => typeof d.value === 'number' && d.value > 0).length
  const missed = days.filter((d) => d.value === 'm').length
  // Only the kinds that are on the map go in the legend, in the usual order.
  const kinds = icons ? SESSION_LABELS.filter((l) => days.some((d) => d.tag === l.id)) : []
  return (
    <Card
      title="Consistency"
      subtitle={subtitle}
      icon={<PlanIcon width={20} height={20} />}
      className="h-full"
    >
      <figure className="grid w-full grid-cols-[16px_minmax(0,1fr)] gap-x-2 gap-y-1.5 text-xs text-muted">
        <div aria-hidden="true" className="relative col-start-2 h-4">
          {months(weeks).map((m) => (
            <span
              key={m.col}
              className="absolute top-0"
              style={{ left: `${(m.col / weeks.length) * 100}%` }}
            >
              {m.label}
            </span>
          ))}
        </div>
        <div aria-hidden="true" className="col-start-1 grid grid-rows-7 gap-1 text-[11px]">
          {['M', '', 'W', '', 'F', '', 'S'].map((d, i) => (
            <span key={i} className="flex items-center">
              {d}
            </span>
          ))}
        </div>
        <div
          role="img"
          aria-label={`Training days, last ${weeks.length} weeks: ${ran} run days, ${missed} ${missedLabel.toLowerCase()}`}
          className="col-start-2 grid grid-flow-col grid-rows-7 gap-1"
          style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}
        >
          {days.map((d) => (
            <span
              key={d.date}
              title={`${formatShortDate(d.date)}${
                d.value === 'm'
                  ? `: ${missedLabel.toLowerCase()}`
                  : icons && d.tag
                    ? `: ${NAME[d.tag]}`
                    : ''
              }`}
              data-value={d.value}
              className={`flex aspect-square items-center justify-center rounded-[5px] ${fill(d.value)} ${
                typeof d.value === 'number' ? ICON_ON[d.value] : ''
              } ${d.date === today ? TODAY : ''}`}
            >
              {icons && d.tag ? <TagIcon id={d.tag} size="62%" /> : null}
            </span>
          ))}
        </div>
        {/* What the icons mean on the left, in as many lines as it takes; how dark means how much
            keeps its place on the right. */}
        <figcaption className="col-span-2 mt-1 flex items-start justify-between gap-3 whitespace-nowrap">
          <span className="flex max-w-3/5 flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="flex items-center gap-1">
              <i aria-hidden="true" className={`size-2.5 rounded-[3px] ${MISSED}`} />
              {missedLabel}
            </span>
            {kinds.map((k) => (
              <span key={k.id} title={k.name} className="flex items-center gap-1 text-ink">
                <TagIcon id={k.id} size={14} />
                <span className="max-sm:sr-only">{k.name}</span>
              </span>
            ))}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            Less
            {FILL.map((c) => (
              <i key={c} aria-hidden="true" className={`size-2.5 rounded-[3px] ${c}`} />
            ))}
            More
          </span>
        </figcaption>
      </figure>
      {below || footer ? (
        <div
          className={`flex flex-1 flex-col gap-4 border-t border-hairline pt-4 ${below ? '' : 'max-lg:hidden'}`}
        >
          {below}
          {footer ? <div className="flex flex-1 flex-col max-lg:hidden">{footer}</div> : null}
        </div>
      ) : null}
    </Card>
  )
}
