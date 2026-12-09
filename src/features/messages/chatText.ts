import { VOICE } from '../../config/voice'
import type { Message, SendResult } from '../../data/chatDesk'

export const chatName = (c: { otherName: string | null }): string => c.otherName ?? 'Former coach'

/** "14:05" today, "28 Nov 14:05" before. */
export function chatTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(date)
  if (date.toDateString() === now.toDateString()) return time
  const day = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  }).format(date)
  return `${day} ${time}`
}

/** 75 → "1:15" */
export const voiceLength = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** The database stops playing it at the same moment; this only explains it. */
export const voiceExpired = (m: Message, now: number = Date.now()): boolean =>
  Boolean(m.voice?.deleted) || now - Date.parse(m.at) >= VOICE.keepDays * 86_400_000

export const SEND_PROBLEM: Record<Exclude<SendResult, 'sent'>, string> = {
  'too-many': 'That’s a lot of messages. Wait a while and try again.',
  closed: 'This chat is closed, because the coaching has ended.',
  failed: 'We couldn’t send this. Your text is still here; please try again.',
}
