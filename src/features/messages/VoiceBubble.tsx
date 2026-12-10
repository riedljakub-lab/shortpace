import { useEffect, useRef, useState } from 'react'
import type { ChatDesk, Message } from '../../data/chatDesk'
import { voiceExpired, voiceLength } from './chatText'

type State =
  | { kind: 'closed' }
  | { kind: 'loading' }
  | { kind: 'open'; url: string }
  | { kind: 'gone' }
  | { kind: 'failed'; text: string }

/** Loads the recording only when someone wants to hear it. */
export function VoiceBubble({ message, desk }: { message: Message; desk: ChatDesk }) {
  const [state, setState] = useState<State>({ kind: 'closed' })
  const url = useRef<string | null>(null)
  const mounted = useRef(true)
  const voice = message.voice

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (url.current) URL.revokeObjectURL(url.current)
      url.current = null
    }
  }, [])

  if (!voice) return null
  if (state.kind === 'gone' || voiceExpired(message)) return <em>Voice message expired</em>

  async function play() {
    if (!voice || state.kind === 'loading') return
    setState({ kind: 'loading' })
    const result = await desk.voice(voice.path).catch(() => 'failed' as const)
    if (!mounted.current) return
    if (result === 'gone') setState({ kind: 'gone' })
    else if (result === 'failed') {
      setState({ kind: 'failed', text: 'We couldn’t load it. Please try again.' })
    } else {
      url.current = URL.createObjectURL(result)
      setState({ kind: 'open', url: url.current })
    }
  }

  if (state.kind === 'open') {
    return (
      // No captions yet: voice messages have no transcript. Listed as a known gap in the notice.
      // eslint-disable-next-line jsx-a11y/media-has-caption
      <audio
        controls
        autoPlay
        src={state.url}
        aria-label={`Voice message, ${voiceLength(voice.seconds)}`}
        className="w-60 max-w-full"
        onError={() => setState({ kind: 'failed', text: 'This browser can’t play the recording.' })}
      />
    )
  }
  return (
    <>
      <button
        type="button"
        onClick={() => void play()}
        className="flex min-h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline"
      >
        <span aria-hidden="true">▶</span>
        {state.kind === 'loading'
          ? 'Loading…'
          : `Play voice message (${voiceLength(voice.seconds)})`}
      </button>
      {state.kind === 'failed' ? <span role="alert">{state.text}</span> : null}
    </>
  )
}
