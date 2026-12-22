import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import type { Finished, GarminDesk } from '../../data/garminDesk'
import { useLoad } from '../../data/useLoad'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'

type Message = { tone: 'info' | 'warning'; text: string }

const AFTER_FINISH: Record<Finished, Message> = {
  connected: {
    tone: 'info',
    text: 'Garmin Connect is connected. New runs will arrive on their own.',
  },
  taken: {
    tone: 'warning',
    text: 'This Garmin account already sends runs to another ShortPace account. Disconnect it there first.',
  },
  expired: { tone: 'warning', text: 'That took too long. Please try connecting again.' },
  failed: { tone: 'warning', text: 'We couldn’t connect Garmin Connect. Please try again.' },
}

const DENIED: Message = {
  tone: 'info',
  text: 'Garmin Connect wasn’t connected. You can try again any time.',
}

/** What to say once Garmin has sent the runner back, finishing the connection if it can. */
async function afterGarmin(
  desk: GarminDesk,
  result: string,
  code: string | null,
  state: string | null,
): Promise<Message> {
  if (result === 'denied') return DENIED
  return AFTER_FINISH[
    result === 'finish' && code && state ? await desk.finish(code, state) : 'failed'
  ]
}

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(iso),
  )

/** Connect or disconnect Garmin Connect. Shown only to accounts allowed to try it. */
export function GarminCard({ desk }: { desk: GarminDesk }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)
  const allowed = useLoad('garmin-allowed', () => desk.allowed())
  const link = useLoad('garmin-link', () => desk.link())
  const { reload } = link

  // Garmin sent the runner back: finish once, then take the code out of the address.
  const result = params.get('garmin')
  const code = params.get('code')
  const state = params.get('state')
  const finishing = useRef(false)
  useEffect(() => {
    if (!result || finishing.current) return
    finishing.current = true
    void navigate('/settings', { replace: true })
    void afterGarmin(desk, result, code, state).then((m) => {
      setMessage(m)
      reload()
    })
  }, [result, code, state, desk, navigate, reload])

  if (allowed.data !== true) return null

  async function connect() {
    setBusy(true)
    setMessage(null)
    const started = await desk.start()
    if (typeof started === 'object') {
      window.location.assign(started.url)
      return
    }
    setBusy(false)
    setMessage({
      tone: 'warning',
      text:
        started === 'too-many'
          ? 'Too many tries in a short time. Please wait 10 minutes.'
          : started === 'not-allowed'
            ? 'Garmin Connect isn’t open for your account yet.'
            : 'We couldn’t reach Garmin Connect. Please try again.',
    })
  }

  async function disconnect() {
    if (!window.confirm('Disconnect Garmin Connect? New runs will stop arriving.')) return
    setBusy(true)
    const done = await desk.disconnect()
    setBusy(false)
    setMessage(
      done
        ? { tone: 'info', text: 'Garmin Connect is disconnected.' }
        : { tone: 'warning', text: 'We couldn’t disconnect Garmin Connect. Please try again.' },
    )
    reload()
  }

  const connected = link.data ?? null
  return (
    <section
      aria-labelledby="garmin-heading"
      className="flex flex-col gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex items-center gap-3">
        <img
          src={`${import.meta.env.BASE_URL}garmin-connect.png`}
          alt=""
          width={48}
          height={48}
          className="rounded-lg"
        />
        <h2 id="garmin-heading" className="text-xl font-bold tracking-tight">
          Garmin Connect
        </h2>
      </div>

      {link.failed ? (
        <Notice tone="warning">We couldn’t check your Garmin Connect link. Please reload.</Notice>
      ) : link.data === undefined ? (
        <p className="text-muted">Checking…</p>
      ) : connected ? (
        <>
          <p className="text-muted">Connected since {formatDate(connected.connectedAt)}.</p>
          {connected.activityExport ? null : (
            <Notice tone="warning">
              Activity sharing is off, so no runs can arrive. Disconnect, connect again and allow
              activities when Garmin Connect asks.
            </Notice>
          )}
          <div>
            <Button variant="secondary" onClick={() => void disconnect()} disabled={busy}>
              {busy ? 'Working…' : 'Disconnect'}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-muted">
            Connect Garmin Connect and your new runs arrive here on their own. Older runs can still
            come in with a CSV import.
          </p>
          <div>
            <Button onClick={() => void connect()} disabled={busy}>
              {busy ? 'Working…' : 'Connect Garmin Connect'}
            </Button>
          </div>
        </>
      )}

      <div role="status">
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      </div>
    </section>
  )
}
