import { Link, useNavigate } from 'react-router'
import { useChat } from '../../chat/chatContext'
import type { Trainee } from '../../data/coachDesk'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { ChevronDownIcon, CloseIcon } from '../../ui/icons'
import { runnerPath, type CoachSection } from './useChosenRunner'

/**
 * Who the coach is looking at: tap the name to switch runner (staying on the same kind of page),
 * × to go back to the whole squad.
 */
export function RunnerChip({
  runnerId,
  name,
  runner,
  runners,
  section,
}: {
  runnerId: string
  name: string
  runner?: Trainee
  runners: readonly Trainee[]
  section: CoachSection | null
}) {
  const navigate = useNavigate()
  const { chats } = useChat()
  const waiting = new Set(
    (chats ?? [])
      .filter((c) => c.iAmCoach && c.unread && c.otherId !== runnerId)
      .map((c) => c.otherId),
  )
  const options = runners.some((r) => r.id === runnerId)
    ? runners
    : [{ id: runnerId, nickname: name }, ...runners]

  return (
    <div className="flex h-10 max-w-full min-w-0 items-center gap-1 rounded-full border border-hairline bg-paper pr-1 pl-1.5 text-ink shadow-card">
      {runner ? (
        <RunnerAvatar
          runner={runner.look.runner}
          sex={runner.sex}
          level={1}
          crop="square"
          size={28}
          decorative
          className="shrink-0 rounded-full"
        />
      ) : null}
      <span className="relative flex min-w-0 items-center">
        <select
          aria-label="Runner you’re looking at"
          value={runnerId}
          onChange={(e) => void navigate(runnerPath(section ?? 'dashboard', e.target.value, chats))}
          className="max-w-40 min-w-0 cursor-pointer appearance-none truncate rounded-md bg-transparent py-1.5 pr-6 pl-1 text-sm font-semibold"
        >
          {options.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nickname}
              {waiting.has(r.id) ? ' (new message)' : ''}
            </option>
          ))}
        </select>
        <ChevronDownIcon
          width={16}
          height={16}
          aria-hidden="true"
          className="pointer-events-none absolute right-1"
        />
      </span>
      <Link
        to="/coach"
        aria-label="Back to the whole squad"
        title="Back to the whole squad"
        className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-accent-soft hover:text-ink"
      >
        <CloseIcon width={16} height={16} />
      </Link>
    </div>
  )
}
