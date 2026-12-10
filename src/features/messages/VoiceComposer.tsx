import { useEffect, useRef, useState } from 'react'
import { VOICE } from '../../config/voice'
import type { SendResult } from '../../data/chatDesk'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'
import { newRunId as newId } from '../log/runDraft'
import { SEND_PROBLEM, voiceLength } from './chatText'
import type { useRecorder } from './useRecorder'

/** Shown instead of the text box while recording, and until it is sent or discarded. */
export function VoiceComposer({
  recorder,
  listener,
  onSend,
  onSent,
}: {
  recorder: ReturnType<typeof useRecorder>
  listener: string
  onSend: (id: string, blob: Blob, seconds: number) => Promise<SendResult>
  onSent: () => void
}) {
  const { state, stop, discard } = recorder
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const working = useRef(false)
  const mounted = useRef(true)
  // One id per recording: a retry is the same message.
  const id = useRef(newId())
  const first = useRef<HTMLDivElement>(null)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  // The button that was pressed is gone, so focus moves to the new controls.
  useEffect(() => {
    first.current?.focus()
  }, [state.kind])

  async function send() {
    if (working.current || state.kind !== 'ready') return
    working.current = true
    setBusy(true)
    setProblem(null)
    const { blob, seconds } = state.recording
    const result = await onSend(id.current, blob, seconds).catch(() => 'failed' as const)
    working.current = false
    if (!mounted.current) return
    setBusy(false)
    if (result !== 'sent') {
      setProblem(
        result === 'failed'
          ? 'We couldn’t send this. Your recording is still here; please try again.'
          : SEND_PROBLEM[result],
      )
      return
    }
    discard()
    onSent()
  }

  return (
    <div
      ref={first}
      role="group"
      aria-label="Voice message"
      tabIndex={-1}
      className="flex flex-col gap-3 rounded-lg border border-hairline bg-paper p-4 outline-none"
    >
      {state.kind === 'asking' ? (
        <>
          <p role="status">Your browser asks for the microphone…</p>
          <div>
            <Button variant="secondary" onClick={discard}>
              Cancel
            </Button>
          </div>
        </>
      ) : null}
      {state.kind === 'recording' ? (
        <>
          <p className="flex items-center gap-2 font-semibold">
            <span aria-hidden="true" className="size-3 animate-pulse rounded-full bg-highlight" />
            Recording
            {/* Not read aloud every second. */}
            <span aria-hidden="true" className="tabular-nums">
              {voiceLength(state.seconds)} of {voiceLength(VOICE.maxSeconds)}
            </span>
          </p>
          <div className="flex flex-wrap gap-3">
            <Button onClick={stop}>Stop</Button>
            <Button variant="secondary" onClick={discard}>
              Discard
            </Button>
          </div>
        </>
      ) : null}
      {state.kind === 'ready' ? (
        <>
          <p className="font-semibold">
            Your voice message ({voiceLength(state.recording.seconds)})
          </p>
          {/* A recording of your own voice, no transcript to caption. */}
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio
            controls
            src={state.recording.url}
            aria-label="Listen before sending"
            className="w-full"
          />
          <p className="text-sm text-muted">
            Only you and {listener} can listen. The recording is deleted after {VOICE.keepDays}{' '}
            days.
          </p>
          <div role="alert" className="empty:hidden">
            {problem ? <Notice tone="warning">{problem}</Notice> : null}
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="cta" onClick={() => void send()} disabled={busy}>
              {busy ? 'Sending…' : 'Send voice message'}
            </Button>
            <Button variant="secondary" onClick={discard} disabled={busy}>
              Discard
            </Button>
          </div>
        </>
      ) : null}
    </div>
  )
}
