import { Link } from 'react-router'
import { badge, unreadIn, useChat } from '../../chat/chatContext'
import type { Trainee } from '../../data/coachDesk'
import { MessageIcon, PlanIcon } from '../../ui/icons'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { runnerPath } from './useChosenRunner'

const ACTION =
  'inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-md border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors'
const QUIET = 'border-hero-line bg-hero-raised text-on-hero hover:bg-accent-soft hover:text-accent'
/** Inverse: the step a coach takes most. */
const MAIN = 'border-transparent bg-on-hero text-hero hover:bg-paper'

/** Top of a trainee's hero: who it is, and the two things a coach does next. */
export function TraineeHead({ trainee, distance }: { trainee: Trainee; distance: string }) {
  const { chats } = useChat()
  const unread = unreadIn(chats?.filter((c) => c.otherId === trainee.id) ?? null, true)
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-hero-line pb-5">
      <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
        <RunnerAvatar
          runner={trainee.look.runner}
          sex={trainee.sex}
          level={1}
          crop="square"
          size={44}
          decorative
        />
        <div className="min-w-0">
          <h1
            tabIndex={-1}
            title={trainee.nickname}
            className="truncate font-display text-xl font-bold tracking-tight outline-none"
          >
            {trainee.nickname}
          </h1>
          <p className="truncate text-sm text-on-hero-muted">
            {trainee.realName ? `${trainee.realName} · ` : ''}
            {distance}
          </p>
        </div>
      </div>
      <div className="flex gap-2 max-sm:w-full">
        <Link
          to={runnerPath('messages', trainee.id, chats)}
          aria-label={`Message ${trainee.nickname}${unread ? `, ${badge(unread)} unread` : ''}`}
          className={`${ACTION} ${QUIET}`}
        >
          <MessageIcon width={16} height={16} />
          Message
          {unread ? (
            <span
              aria-hidden="true"
              className="min-w-5 rounded-full bg-cta px-1.5 text-center text-xs leading-5 font-bold text-on-cta tabular-nums"
            >
              {badge(unread)}
            </span>
          ) : null}
        </Link>
        <Link
          to={runnerPath('plan', trainee.id, chats)}
          aria-label={`Open plan of ${trainee.nickname}`}
          className={`${ACTION} ${MAIN}`}
        >
          <PlanIcon width={16} height={16} />
          Open plan
        </Link>
      </div>
    </div>
  )
}
