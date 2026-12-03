import { Link } from 'react-router'
import { useAuth } from '../../auth/authContext'
import { badge, useChat } from '../../chat/chatContext'
import { Button } from '../../ui/Button'
import { chatName, chatTime } from './chatText'

/** The list of chats, for one side: the runner's, or the coach's. */
export function MessagesPage({ asCoach = false }: { asCoach?: boolean }) {
  const { status } = useAuth()
  const { chats, failed, refresh, desk } = useChat()
  const mine = chats?.filter((c) => c.iAmCoach === asCoach) ?? null
  const base = asCoach ? '/coach/messages' : '/messages'

  return (
    <section className="flex max-w-2xl flex-col gap-4">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Messages</h1>
      {failed ? (
        <div className="flex flex-col gap-3">
          <p role="alert">We can’t reach the server. Your messages are safe.</p>
          <div>
            <Button onClick={() => void refresh()}>Try again</Button>
          </div>
        </div>
      ) : mine === null ? (
        <p role="status">Loading…</p>
      ) : null}
      {mine && !mine.length && !failed ? (
        <div className="flex flex-col gap-2 rounded-xl border border-hairline bg-surface shadow-card p-6">
          <p className="text-lg font-semibold">No messages yet</p>
          <p className="text-muted">
            {!desk && status === 'out' ? (
              <>
                Messages need an account.{' '}
                <Link to="/login" className="font-semibold text-accent underline">
                  Log in
                </Link>{' '}
                to see yours.
              </>
            ) : asCoach ? (
              'You’ll write with your trainees here.'
            ) : (
              'You’ll write with your coach here, once you have one.'
            )}
          </p>
        </div>
      ) : null}
      {mine?.length ? (
        <ul aria-label="Chats" className="flex flex-col gap-2">
          {mine.map((c) => (
            <li key={c.id}>
              <Link
                to={`${base}/${c.id}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-paper p-4 hover:bg-accent-soft"
              >
                <span className="min-w-0">
                  <span className={`block truncate ${c.unread ? 'font-bold' : 'font-semibold'}`}>
                    {chatName(c)}
                    {c.active ? '' : ' · ended'}
                  </span>{' '}
                  <span className="block truncate text-sm text-muted">
                    {c.lastBody || c.lastVoice
                      ? `${c.lastMine ? 'You: ' : ''}${c.lastVoice ? 'Voice message' : c.lastBody}`
                      : c.active
                        ? 'Say hello'
                        : 'No messages'}
                  </span>
                </span>{' '}
                <span className="flex shrink-0 flex-col items-end gap-1 text-sm text-muted">
                  {c.lastAt ? <span>{chatTime(c.lastAt)}</span> : null}{' '}
                  {c.unread ? (
                    <span className="rounded-full bg-cta px-2 text-xs font-bold text-on-cta">
                      {badge(c.unread)}
                      <span className="sr-only"> unread</span>
                    </span>
                  ) : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
