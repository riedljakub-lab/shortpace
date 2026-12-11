import type { SupabaseClient } from '@supabase/supabase-js'
import { REACTIONS, type Reaction } from '../config/emoji'

export interface Chat {
  id: string
  iAmCoach: boolean
  otherId: string | null
  /** null = a former coach whose name we may no longer see. */
  otherName: string | null
  /** false = coaching ended: read only. */
  active: boolean
  lastBody: string | null
  lastVoice: boolean
  lastMine: boolean
  lastAt: string | null
  unread: number
}
export interface Message {
  id: string
  mine: boolean
  body: string
  at: string
  voice?: { path: string; seconds: number; deleted: boolean }
  /** From the person it was sent to. */
  reaction?: Reaction
}
export type SendResult = 'sent' | 'too-many' | 'closed' | 'failed'
export const CHAT_PAGE = 50

/** One person's chats. The database decides who may read and write. */
export interface ChatDesk {
  /** These two throw when the server can't be reached. */
  chats(): Promise<Chat[]>
  /** Newest page, or the page before a message. Oldest first, for showing. */
  messages(chatId: string, before?: Message): Promise<Message[]>
  /** Same id again = same message, so a retry never sends twice. */
  send(chatId: string, id: string, body: string): Promise<SendResult>
  /** Uploads, then sends. Same id again = same message. */
  sendVoice(chatId: string, id: string, blob: Blob, seconds: number): Promise<SendResult>
  /** The recording, or 'gone' when it expired or may no longer be heard. */
  voice(path: string): Promise<Blob | 'gone' | 'failed'>
  markRead(chatId: string): Promise<void>
  /** React to a message sent to you; null takes it back. false = it didn't work. */
  react(messageId: string, reaction: Reaction | null): Promise<boolean>
  /** Calls back on every change, and once the live connection is (back) up. */
  listen(onChange: () => void, onLive: (live: boolean) => void): () => void
}

type Row = Record<string, unknown>

const toMessage =
  (me: string) =>
  (r: Row): Message => ({
    id: String(r.id),
    mine: r.sender_id === me,
    body: String(r.body ?? ''),
    at: String(r.created_at),
    ...(REACTIONS.some((x) => x === r.reaction) ? { reaction: r.reaction as Reaction } : {}),
    ...(r.kind === 'voice'
      ? {
          voice: {
            path: String(r.voice_path),
            seconds: Number(r.voice_seconds),
            deleted: r.voice_deleted_at !== null,
          },
        }
      : {}),
  })

function toResult(error: { code?: string } | null): SendResult {
  if (!error) return 'sent'
  if (error.code === '54000') return 'too-many'
  return error.code === '42501' ? 'closed' : 'failed'
}

/** Storage errors carry the real status in `statusCode`, or only in `status`. 0 = no answer. */
function statusOf(error: unknown): number {
  const e = (error ?? {}) as { statusCode?: unknown; status?: unknown }
  return Number(e.statusCode) || Number(e.status) || 0
}
const isDuplicate = (error: unknown) =>
  statusOf(error) === 409 || (error as { error?: string }).error === 'Duplicate'
const isRefused = (error: unknown) => statusOf(error) === 403

export function createChatDesk(db: SupabaseClient, me: string): ChatDesk {
  return {
    chats: async () => {
      const { data, error } = await db.rpc('my_chats')
      if (error) throw new Error(error.message)
      return (data as Row[]).map((r) => ({
        id: String(r.conversation_id),
        iAmCoach: r.i_am_coach === true,
        otherId: r.other_id as string | null,
        otherName: r.other_nickname as string | null,
        active: r.active === true,
        lastBody: r.last_body as string | null,
        lastVoice: r.last_kind === 'voice',
        lastMine: r.last_mine === true,
        lastAt: r.last_at as string | null,
        unread: Number(r.unread),
      }))
    },
    messages: async (chatId, before) => {
      let q = db
        .from('message')
        .select(
          'id, sender_id, body, created_at, kind, voice_path, voice_seconds, voice_deleted_at, reaction',
        )
        .eq('conversation_id', chatId)
      if (before) {
        // Two messages can share a moment, so the id decides between them.
        q = q.or(
          `created_at.lt."${before.at}",and(created_at.eq."${before.at}",id.lt.${before.id})`,
        )
      }
      const { data, error } = await q
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(CHAT_PAGE)
      if (error) throw new Error(error.message)
      return (data as Row[]).map(toMessage(me)).reverse()
    },
    send: async (chatId, id, body) => {
      const { error } = await db.rpc('send_message', {
        p_conversation: chatId,
        p_id: id,
        p_body: body,
      })
      return toResult(error)
    },
    sendVoice: async (chatId, id, blob, seconds) => {
      const { error: upload } = await db.storage
        .from('voice')
        .upload(`${chatId}/${id}`, blob, { contentType: blob.type, upsert: false })
      // "Already there" is what a retry after a lost reply looks like.
      // Refused? Then send_voice below says why (closed chat, or the recording is missing).
      if (upload && !isDuplicate(upload) && !isRefused(upload)) return 'failed'
      const { error } = await db.rpc('send_voice', {
        p_conversation: chatId,
        p_id: id,
        p_seconds: seconds,
      })
      if (error?.code === '22023' && upload && isRefused(upload)) return 'too-many'
      return toResult(error)
    },
    voice: async (path) => {
      const { data, error } = await db.storage.from('voice').download(path)
      if (!error && data) return data
      const status = statusOf(error)
      return status >= 400 && status < 500 ? 'gone' : 'failed'
    },
    markRead: async (chatId) => {
      await db.rpc('mark_read', { conv: chatId })
    },
    react: async (messageId, reaction) => {
      const { error } = await db.rpc('react', { p_message: messageId, p_reaction: reaction })
      return !error
    },
    listen: (onChange, onLive) => {
      const channel = db
        .channel(`messages-${me}`)
        // No filter needed: the server sends only rows this person may read.
        .on('postgres_changes', { event: '*', schema: 'public', table: 'message' }, () =>
          onChange(),
        )
        .subscribe((status) => onLive(status === 'SUBSCRIBED'))
      return () => void db.removeChannel(channel)
    },
  }
}
