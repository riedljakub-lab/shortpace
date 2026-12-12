import type { ComponentType, CSSProperties, SVGProps } from 'react'
import { formatShortDate } from '../../domain/dates'
import { formatKm } from '../../domain/pace'
import type { UpcomingRace } from '../../domain/races'
import { ClockIcon, FlagIcon, RulerIcon } from '../../ui/icons'
import { useFit } from '../../ui/useFit'
import { minutesText } from '../log/runDraft'

const ROW = 28
const ON_PHONE = 2
/** A desktop makes room for two, even when the squad is under them. */
const AT_LEAST = 2

/** Distance or time as on a session: icon, then the number. Keeps its column when not set. */
function Amount({
  Icon,
  term,
  children,
}: {
  Icon: ComponentType<SVGProps<SVGSVGElement>>
  term: string
  children: string | null
}) {
  return (
    <span className="flex items-center gap-1.5 font-semibold">
      {children ? (
        <>
          <Icon
            width={16}
            height={16}
            aria-hidden="true"
            className="shrink-0 text-muted @max-sm:hidden"
          />
          <span className="sr-only">{term} </span>
          {children}
        </>
      ) : null}
    </span>
  )
}

/**
 * The races still ahead, one row each. A phone shows the next two; a desktop as many as fit in
 * the room the card has left, so thirty races never make the card taller.
 */
export function UpcomingRaces({ races }: { races: readonly UpcomingRace[] }) {
  const { ref, rows } = useFit({ height: ROW, gap: 0 })
  const shown = races.slice(0, rows)
  const count = races.length
  return (
    <section
      aria-labelledby="races-title"
      className="flex flex-col gap-2 lg:max-h-(--all) lg:flex-1"
      // The heading's 28px on top of the rows: with few races the squad below gets the room.
      style={{ '--all': `${count * ROW + 28}px` } as CSSProperties}
    >
      <h3 id="races-title" className="text-sm leading-5 font-semibold">
        {count === 1 ? 'Next race' : 'Next races'}
        {shown.length < count ? (
          <span className="font-normal text-muted">
            {' '}
            · {shown.length} of {count}
          </span>
        ) : null}
      </h3>
      <div
        ref={ref}
        className="@container relative h-(--phone) lg:h-auto lg:min-h-(--least) lg:flex-1"
        style={
          {
            '--phone': `${Math.min(ON_PHONE, count) * ROW}px`,
            '--least': `${Math.min(AT_LEAST, count) * ROW}px`,
          } as CSSProperties
        }
      >
        {/* One grid for all rows, so km sits under km and time under time. */}
        <ul
          aria-labelledby="races-title"
          className="absolute inset-x-0 top-0 grid grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] gap-x-2 text-sm whitespace-nowrap tabular-nums @sm:gap-x-3"
        >
          {shown.map((r, i) => (
            <li
              key={`${r.date}-${i}`}
              className="col-span-full grid grid-cols-subgrid items-center"
              style={{ height: ROW }}
            >
              <FlagIcon width={16} height={16} aria-hidden="true" className="text-danger" />
              <span className="text-muted">
                {/* A narrow card keeps its room for the name. */}
                <span className="@max-sm:sr-only">{formatShortDate(r.date).split(' ')[0]} </span>
                {formatShortDate(r.date).split(' ').slice(1).join(' ')}
              </span>
              <span title={r.name} className="truncate font-semibold">
                {r.name}
              </span>
              <Amount Icon={RulerIcon} term="Distance">
                {r.km === undefined ? null : `${formatKm(r.km)} km`}
              </Amount>
              <Amount Icon={ClockIcon} term="Time">
                {r.min === undefined ? null : minutesText(r.min)}
              </Amount>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
