import type { CSSProperties } from 'react'
import { formatShortDate } from '../../domain/dates'
import { formatKm } from '../../domain/pace'
import { raceTime, type UpcomingRace } from '../../domain/races'
import { FlagIcon } from '../../ui/icons'
import { useFit } from '../../ui/useFit'

const ROW = 28
const ON_PHONE = 3
/** A desktop makes room for two, even when the squad is under them. */
const AT_LEAST = 2

/**
 * The races still ahead, one row each. A phone shows the next three; a desktop as many as fit in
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
        className="relative h-(--phone) lg:h-auto lg:min-h-(--least) lg:flex-1"
        style={
          {
            '--phone': `${Math.min(ON_PHONE, count) * ROW}px`,
            '--least': `${Math.min(AT_LEAST, count) * ROW}px`,
          } as CSSProperties
        }
      >
        <ul aria-labelledby="races-title" className="absolute inset-x-0 top-0">
          {shown.map((r, i) => (
            <li
              key={`${r.date}-${i}`}
              className="flex items-center gap-2 text-sm whitespace-nowrap tabular-nums"
              style={{ height: ROW }}
            >
              <FlagIcon
                width={16}
                height={16}
                aria-hidden="true"
                className="shrink-0 text-danger"
              />
              <span className="min-w-20 shrink-0 text-muted">{formatShortDate(r.date)}</span>
              <span title={r.name} className="min-w-0 flex-1 truncate font-semibold">
                {r.name}
              </span>
              {r.km === undefined ? null : <span className="shrink-0">{formatKm(r.km)} km</span>}
              {r.min === undefined ? null : (
                <span className="shrink-0 font-semibold">{raceTime(r.min)}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
