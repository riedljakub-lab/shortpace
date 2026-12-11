import { useNavigate } from 'react-router'
import { useChat } from '../../chat/chatContext'
import { ChevronDownIcon } from '../../ui/icons'
import { runnerPath, type useChosenRunner } from './useChosenRunner'

const SQUAD = ''

/**
 * The title of coach mode: the runner you're looking at, or "Squad". Tapping it switches runner
 * or goes back to the squad: a native picker lies over the words.
 */
export function RunnerSwitch({ chosen }: { chosen: ReturnType<typeof useChosenRunner> }) {
  const navigate = useNavigate()
  const { chats } = useChat()
  const { runnerId, runners, name, section } = chosen
  const waiting = new Set((chats ?? []).filter((c) => c.iAmCoach && c.unread).map((c) => c.otherId))
  // Until the list is in, the runner on screen is the only one we know.
  const options =
    runnerId && !runners.some((r) => r.id === runnerId)
      ? [{ id: runnerId, nickname: name }, ...runners]
      : runners
  return (
    <div className="relative flex min-w-0 items-center gap-1 rounded-md has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-highlight">
      <span className="truncate font-display text-2xl font-bold tracking-tight sm:text-3xl">
        {runnerId ? name : 'Squad'}
      </span>
      {options.length ? (
        <>
          <ChevronDownIcon width={20} height={20} aria-hidden="true" className="shrink-0" />
          <select
            aria-label="Switch runner"
            value={runnerId ?? SQUAD}
            onChange={(e) =>
              void navigate(
                e.target.value === SQUAD
                  ? '/coach'
                  : runnerPath(section ?? 'dashboard', e.target.value, chats),
              )
            }
            className="absolute inset-0 w-full cursor-pointer appearance-none text-base opacity-0"
          >
            {options.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nickname}
                {r.id !== runnerId && waiting.has(r.id) ? ' (new message)' : ''}
              </option>
            ))}
            <option value={SQUAD}>Whole squad</option>
          </select>
        </>
      ) : null}
    </div>
  )
}
