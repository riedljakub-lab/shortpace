import { Link } from 'react-router'
import { badge } from '../../chat/chatContext'
import type { SquadHead } from '../../data/inviteDesk'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { useFit } from '../../ui/useFit'

// One head with its name, in px: the same numbers as the classes below.
const HEAD = { width: 64, height: 64, gap: 8 }

const BOX = 'flex h-16 w-16 flex-col items-center gap-1'

/**
 * A squad as heads: nickname and runner, nothing about their running. It fills the room the card
 * has left and no more; whoever doesn't fit is counted in the last place.
 */
export function SquadHeads({
  squad,
  title = 'Your squad',
  moreTo,
}: {
  /** `to`: where a tap on this head goes (the coach's view). */
  squad: readonly (SquadHead & { to?: string })[]
  title?: string
  /** Where the number of the remaining ones goes. */
  moreTo?: string
}) {
  const { ref, rows, columns } = useFit(HEAD)
  const coach = squad.find((h) => h.coach)
  const places = rows * columns
  const shown = squad.length > places ? squad.slice(0, places - 1) : squad
  const rest = squad.length - shown.length
  // The others: their first three faces in one tile, at half size so the pixels stay sharp.
  const more = rest ? (
    <>
      <span
        aria-hidden="true"
        className="flex size-11 flex-wrap content-center justify-center overflow-hidden rounded-lg bg-accent-soft"
      >
        {squad.slice(shown.length, shown.length + 3).map((h, i) => (
          <RunnerAvatar
            key={i}
            runner={h.look.runner}
            sex={h.sex}
            level={1}
            crop="square"
            size={22}
            decorative
            className="rounded-none"
          />
        ))}
      </span>
      <span className="text-center text-xs whitespace-nowrap">
        {rest > 99 ? badge(rest) : `+${rest}`} others
      </span>
    </>
  ) : null
  return (
    <section aria-labelledby="squad-title" className="flex flex-1 flex-col gap-3">
      <h3 id="squad-title" className="text-sm font-semibold">
        {title}
        {coach ? (
          <span className="font-normal text-muted"> · coached by {coach.nickname}</span>
        ) : null}
      </h3>
      <div ref={ref} className="relative min-h-16 flex-1">
        <ul className="absolute inset-x-0 top-0 flex flex-wrap gap-2">
          {shown.map((h) => {
            const head = (
              <>
                <span
                  className={`rounded-lg ${h.coach ? 'ring-2 ring-highlight ring-offset-2 ring-offset-surface' : ''}`}
                >
                  <RunnerAvatar
                    runner={h.look.runner}
                    sex={h.sex}
                    level={1}
                    crop="square"
                    size={44}
                    decorative
                  />
                </span>
                <span title={h.nickname} className="w-full truncate text-center text-xs">
                  {h.nickname}
                  {h.coach ? <span className="sr-only"> (coach)</span> : null}
                </span>
              </>
            )
            return (
              <li key={h.to ?? `${h.coach}-${h.nickname}`}>
                {h.to ? (
                  <Link to={h.to} className={`${BOX} rounded-md`}>
                    {head}
                  </Link>
                ) : (
                  <span className={BOX}>{head}</span>
                )}
              </li>
            )
          })}
          {more ? (
            <li>
              {moreTo ? (
                <Link to={moreTo} className={`${BOX} rounded-md`}>
                  {more}
                </Link>
              ) : (
                <span className={BOX}>{more}</span>
              )}
            </li>
          ) : null}
        </ul>
      </div>
      {coach && squad.length === 1 ? (
        <p className="text-sm text-muted">
          Teammates show up here once they show themselves to the squad.
        </p>
      ) : null}
    </section>
  )
}
