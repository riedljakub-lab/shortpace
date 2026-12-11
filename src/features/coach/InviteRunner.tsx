import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { InviteDesk, OpenInvitation } from '../../data/inviteDesk'
import { Button } from '../../ui/Button'
import { buttonClass } from '../../ui/buttonClass'
import { Card } from '../../ui/Card'
import { PlusIcon, ShareIcon } from '../../ui/icons'
import { isTouch } from '../../ui/touch'
import { TextField } from '../../ui/form'
import { Notice } from '../../ui/Notice'
import { useLoad } from '../../data/useLoad'
import { inviteLink, showCode } from '../invite/code'

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))

/** What the runner reads in their messenger, before the link. */
const inviteText = (code: string, expiresAt: string) =>
  `Join me on ShortPace so I can plan your running. Your code is ${showCode(code)}, open until ${day(expiresAt)}.`

/** Phones have a share sheet with every messenger; laptops get direct buttons instead. */
const canShare = () => isTouch() && typeof navigator.share === 'function'

/** The coach makes an invitation, shares it however they like, and can take it back until used. */
export function InviteRunner({ desk }: { desk: InviteDesk }) {
  const [label, setLabel] = useState('')
  const [created, setCreated] = useState<{ code: string; label: string; expiresAt: string } | null>(
    null,
  )
  const [message, setMessage] = useState<{ tone: 'info' | 'warning'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const working = useRef(false)
  const mounted = useRef(true)

  const { data: list, failed: listFailed, reload } = useLoad('invitations', () => desk.open())

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (working.current) return
    const name = label.trim()
    if (name.length > 60) {
      setMessage({ tone: 'warning', text: 'Keep the note under 60 characters.' })
      return
    }
    working.current = true
    setBusy(true)
    setMessage(null)
    const result = await desk.create(name).catch(() => 'failed' as const)
    working.current = false
    if (!mounted.current) return
    setBusy(false)
    if (result === 'too-many') {
      setMessage({
        tone: 'warning',
        text: 'You have 20 open invitations. Cancel one to make room.',
      })
    } else if (result === 'failed') {
      setMessage({ tone: 'warning', text: 'We couldn’t make a code. Please try again.' })
    } else {
      setCreated({ ...result, label: name })
      setLabel('')
      reload()
    }
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text)
      setMessage({ tone: 'info', text: `${what} copied.` })
    } catch {
      setMessage({
        tone: 'warning',
        text: `Copying didn’t work. Select the ${what.toLowerCase()} and copy it by hand.`,
      })
    }
  }

  async function share(code: string, expiresAt: string) {
    try {
      await navigator.share({
        title: 'ShortPace',
        text: inviteText(code, expiresAt),
        url: inviteLink(code),
      })
    } catch (error) {
      // Closing the share sheet is not a problem worth a message.
      if ((error as Error).name === 'AbortError') return
      setMessage({ tone: 'warning', text: 'Sharing didn’t work. Copy the link instead.' })
    }
  }

  async function cancel(invitation: OpenInvitation) {
    const ok = await desk.cancel(invitation.id).catch(() => false)
    if (!mounted.current) return
    if (ok) {
      setCreated(null)
      setMessage({ tone: 'info', text: 'Invitation cancelled.' })
      reload()
    } else {
      setMessage({
        tone: 'warning',
        text: 'We couldn’t cancel it. It still works; please try again.',
      })
    }
  }

  const inviteMessage = created
    ? `${inviteText(created.code, created.expiresAt)} ${inviteLink(created.code)}`
    : ''

  return (
    <Card
      id="invite-heading"
      title="Invite a runner"
      subtitle="Send a link in your usual messenger"
      icon={<PlusIcon width={20} height={20} />}
      className="max-w-2xl"
    >
      <form
        onSubmit={(e) => void handleCreate(e)}
        noValidate
        className="flex flex-wrap items-end gap-3"
      >
        <div className="min-w-56 flex-1">
          <TextField
            id="invite-label"
            label="For whom (optional)"
            hint="A note for you. The runner doesn’t see it."
            autoComplete="off"
            value={label}
            onChange={(e) => {
              setLabel(e.target.value)
              setMessage(null)
            }}
          />
        </div>
        <Button type="submit" disabled={busy}>
          {busy ? 'One moment…' : 'Create invite'}
        </Button>
      </form>

      <div role="status" className="empty:hidden">
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      </div>

      {created ? (
        <div className="flex flex-col gap-3 rounded-lg bg-canvas p-4">
          <p className="wrap-anywhere">
            Send this to {created.label || 'your runner'}. It works once, until{' '}
            {day(created.expiresAt)}. <strong>You see it only now.</strong>
          </p>
          <p className="font-display text-4xl font-bold tracking-widest select-all">
            {showCode(created.code)}
          </p>
          <p className="text-sm break-all text-muted select-all">{inviteLink(created.code)}</p>
          {canShare() ? (
            <Button variant="cta" onClick={() => void share(created.code, created.expiresAt)}>
              <ShareIcon width={18} height={18} />
              Share invite
            </Button>
          ) : (
            <div className="flex flex-wrap gap-3">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(inviteMessage)}`}
                target="_blank"
                rel="noreferrer"
                className={buttonClass('cta')}
              >
                Send on WhatsApp
              </a>
              <a
                href={`mailto:?subject=${encodeURIComponent('Join me on ShortPace')}&body=${encodeURIComponent(inviteMessage)}`}
                className={buttonClass('secondary')}
              >
                Send by email
              </a>
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => void copy(inviteLink(created.code), 'Link')}>
              Copy link
            </Button>
            <Button variant="secondary" onClick={() => void copy(showCode(created.code), 'Code')}>
              Copy code
            </Button>
          </div>
        </div>
      ) : null}

      {listFailed ? (
        <div className="flex flex-col items-start gap-2">
          <p role="alert">We couldn’t load your open invitations.</p>
          <Button variant="secondary" onClick={reload}>
            Try again
          </Button>
        </div>
      ) : null}
      {list?.length ? (
        <ul aria-label="Open invitations" className="flex flex-col gap-2">
          {list.map((i) => (
            <li
              key={i.id}
              className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2"
            >
              <span className="min-w-0 wrap-anywhere">
                <strong>{i.label || 'No note'}</strong>{' '}
                <span className="text-sm text-muted">
                  {i.expired ? 'expired' : 'until'} {day(i.expiresAt)}
                </span>
              </span>
              {i.expired ? null : (
                <Button
                  variant="ghost"
                  className="px-2"
                  aria-label={`Cancel invitation: ${i.label || 'no note'}, until ${day(i.expiresAt)}`}
                  onClick={() => void cancel(i)}
                >
                  Cancel
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  )
}
