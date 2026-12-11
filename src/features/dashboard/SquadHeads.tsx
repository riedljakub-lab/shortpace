import type { SquadHead } from '../../data/inviteDesk'
import { RunnerAvatar } from '../../ui/RunnerAvatar'

/** Your coach and teammates as heads: nickname and runner, nothing about their running. */
export function SquadHeads({ squad }: { squad: readonly SquadHead[] }) {
  const coach = squad.find((h) => h.coach)
  const mates = squad.filter((h) => !h.coach)
  return (
    <section aria-labelledby="squad-title" className="flex flex-col gap-3">
      <h3 id="squad-title" className="text-sm font-semibold">
        Your squad
        {coach ? (
          <span className="font-normal text-muted"> · coached by {coach.nickname}</span>
        ) : null}
      </h3>
      <ul className="flex flex-wrap gap-x-3 gap-y-3">
        {squad.map((h) => (
          <li key={`${h.coach}-${h.nickname}`} className="flex w-16 flex-col items-center gap-1">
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
            <span className="w-full truncate text-center text-xs">
              {h.nickname}
              {h.coach ? <span className="sr-only"> (coach)</span> : null}
            </span>
          </li>
        ))}
      </ul>
      {mates.length ? null : (
        <p className="text-sm text-muted">
          Teammates show up here once they show themselves to the squad.
        </p>
      )}
    </section>
  )
}
