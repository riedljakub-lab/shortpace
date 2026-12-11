import { useNavigate } from 'react-router'
import { useChat } from '../../chat/chatContext'
import { ChevronDownIcon } from '../../ui/icons'
import { runnerPath, useChosenRunner } from './useChosenRunner'

const SQUAD = ''

/**
 * Phones and tablets: tapping the runner's name in the page title switches runner, or goes back
 * to the squad. A native picker lies over the title, so put it inside a `relative` wrapper.
 * Desktops have the chip in the header instead.
 */
export function RunnerSwitch() {
  const navigate = useNavigate()
  const { chats } = useChat()
  const { runnerId, runners, section } = useChosenRunner(true)
  if (!runnerId || !runners.length) return null
  return (
    <>
      <ChevronDownIcon width={20} height={20} aria-hidden="true" className="shrink-0 lg:hidden" />
      <select
        aria-label="Switch runner"
        value={runnerId}
        onChange={(e) =>
          void navigate(
            e.target.value === SQUAD
              ? '/coach'
              : runnerPath(section ?? 'dashboard', e.target.value, chats),
          )
        }
        className="absolute inset-0 w-full cursor-pointer appearance-none rounded-md text-base opacity-0 lg:hidden"
      >
        {runners.map((r) => (
          <option key={r.id} value={r.id}>
            {r.nickname}
          </option>
        ))}
        <option value={SQUAD}>Whole squad</option>
      </select>
    </>
  )
}
