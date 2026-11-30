import { useCallback, useEffect, useRef, useState } from 'react'
import { VOICE, VOICE_TYPES } from '../../config/voice'

export interface Recording {
  blob: Blob
  /** For listening before sending. Only valid while this recording is shown. */
  url: string
  seconds: number
}
export type RecorderState =
  | { kind: 'idle'; problem?: string }
  | { kind: 'asking' }
  | { kind: 'recording'; seconds: number }
  | { kind: 'ready'; recording: Recording }

function problemFor(error: unknown): string {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'The browser didn’t give us the microphone. Allow it in the address bar, or write instead.'
  }
  if (name === 'NotFoundError') return 'We couldn’t find a microphone. You can write instead.'
  if (name === 'NotReadableError') {
    return 'Another app is using the microphone. Close it and try again.'
  }
  return 'Recording didn’t work. Please try again, or write instead.'
}

/** Records one message. The microphone is on only while recording, never a moment longer. */
export function useRecorder() {
  const [state, setState] = useState<RecorderState>({ kind: 'idle' })
  const stream = useRef<MediaStream | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined)
  const url = useRef<string | null>(null)
  // Goes up on every start, discard and leave: answers for an older attempt are thrown away.
  const attempt = useRef(0)

  const release = useCallback(() => {
    clearInterval(timer.current)
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    const old = recorder.current
    recorder.current = null
    if (old && old.state !== 'inactive') old.stop()
    if (url.current) URL.revokeObjectURL(url.current)
    url.current = null
  }, [])

  const discard = useCallback(() => {
    attempt.current++
    release()
    setState({ kind: 'idle' })
  }, [release])

  // Leaving the chat turns the microphone off, even while the permission question is open.
  useEffect(
    () => () => {
      attempt.current++
      release()
    },
    [release],
  )

  const start = useCallback(async () => {
    const mine = ++attempt.current
    release()
    const type =
      typeof MediaRecorder === 'undefined'
        ? undefined
        : VOICE_TYPES.find((t) => MediaRecorder.isTypeSupported(t))
    if (!type || !navigator.mediaDevices?.getUserMedia) {
      setState({ kind: 'idle', problem: 'This browser can’t record. You can write instead.' })
      return
    }
    setState({ kind: 'asking' })
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (mine !== attempt.current) {
        mic.getTracks().forEach((t) => t.stop())
        return
      }
      stream.current = mic
      const rec = new MediaRecorder(mic, {
        mimeType: type,
        audioBitsPerSecond: VOICE.bitsPerSecond,
      })
      recorder.current = rec
      const chunks: Blob[] = []
      const began = performance.now()
      const elapsed = () => Math.floor((performance.now() - began) / 1000)
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      rec.onstop = () => {
        if (mine !== attempt.current) return
        const seconds = Math.min(VOICE.maxSeconds, Math.max(1, elapsed()))
        recorder.current = null
        release()
        const blob = new Blob(chunks, { type: type.split(';')[0] })
        if (!blob.size || blob.size > VOICE.maxBytes) {
          setState({
            kind: 'idle',
            problem: blob.size
              ? 'This recording is too large to send. Please make it shorter.'
              : 'We heard nothing. Please try again.',
          })
          return
        }
        url.current = URL.createObjectURL(blob)
        setState({ kind: 'ready', recording: { blob, url: url.current, seconds } })
      }
      // The microphone disappeared (unplugged, permission taken away): keep what we have.
      mic.getAudioTracks()[0]?.addEventListener('ended', () => {
        if (mine === attempt.current && rec.state !== 'inactive') rec.stop()
      })
      rec.start()
      setState({ kind: 'recording', seconds: 0 })
      timer.current = setInterval(() => {
        const s = elapsed()
        if (s >= VOICE.maxSeconds) {
          clearInterval(timer.current)
          if (rec.state !== 'inactive') rec.stop()
        } else setState({ kind: 'recording', seconds: s })
      }, 250)
    } catch (error) {
      if (mine !== attempt.current) return
      release()
      setState({ kind: 'idle', problem: problemFor(error) })
    }
  }, [release])

  const stop = useCallback(() => {
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop()
  }, [])

  return { state, start, stop, discard }
}
