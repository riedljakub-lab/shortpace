import { useEffect, useRef, useState } from 'react'
import { useChat } from '../../chat/chatContext'
import type { InviteDesk } from '../../data/inviteDesk'
import { useLoad } from '../../data/useLoad'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'
import { CodeForm } from './CodeForm'
import { END_WARNING } from './code'

/** Who coaches you, and the way out. Without a coach: the way in. */
export function YourCoach({ desk, onEnded }: { desk: InviteDesk; onEnded?: () => void }) {
  const { refresh } = useChat()
  const loaded = useLoad('coach', () => desk.myCoach())
  const [ended, setEnded] = useState(false)
  // undefined = not known yet
  const coach = ended ? null : loaded.data
  const [problem, setProblem] = useState<string | null>(null)
  // null = as loaded
  const [shown, setShown] = useState<boolean | null>(null)
  const working = useRef(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  async function end() {
    if (!coach || working.current || !window.confirm(END_WARNING.runner(coach.nickname))) return
    working.current = true
    setProblem(null)
    const ok = await desk.end(coach.coachingId).catch(() => false)
    working.current = false
    if (!mounted.current) return
    if (!ok) {
      setProblem('We couldn’t end it. Your coach still has access; please try again.')
      return
    }
    setEnded(true)
    void refresh()
    onEnded?.()
  }

  async function toggleSquad(next: boolean) {
    setShown(next)
    setProblem(null)
    const ok = await desk.setShownToSquad(next).catch(() => false)
    if (!mounted.current || ok) return
    setShown(!next)
    setProblem('We couldn’t change that. Please try again.')
  }

  if (loaded.failed && coach === undefined) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert">We can’t reach the server to see who coaches you.</p>
        <Button variant="secondary" onClick={loaded.reload}>
          Try again
        </Button>
      </div>
    )
  }
  if (coach === undefined) return <p role="status">Loading…</p>
  if (coach === null) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-muted">You have no coach. If one sent you a code, enter it here.</p>
        <CodeForm />
      </div>
    )
  }
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="wrap-anywhere">
        <strong>{coach.nickname}</strong> {coach.realName ? `(${coach.realName}) ` : ''}coaches you
        and sees your runs, plan and profile.
      </p>
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={shown ?? coach.shownToSquad}
          onChange={(e) => void toggleSquad(e.target.checked)}
          className="mt-1 size-5 accent-accent"
        />
        <span>
          Show me to my squad
          <span className="block text-sm text-muted">
            {coach.nickname}’s other runners see your nickname and runner, and you see theirs.
          </span>
        </span>
      </label>
      <div role="alert" className="empty:hidden">
        {problem ? <Notice tone="warning">{problem}</Notice> : null}
      </div>
      <Button variant="secondary" className="border-danger text-danger" onClick={() => void end()}>
        End coaching
      </Button>
    </div>
  )
}
