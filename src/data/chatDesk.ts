import type { SupabaseClient } from '@supabase/supabase-js'

export interface Chat {
  id: string
  iAmCoach: boolean
  otherId: string | null
  /** null = a former coach whose name we may no longer see. */
  otherName: string | null
  /** false = coaching ended: read only. */
  active: boolean
  lastBody: string | null
  lastMine: boolean
  lastAt: string | null
  unread: number
}
export interface Message {
  id: string
  mine: boolean
  body: string
  at: string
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
  markRead(chatId: string): Promise<void>
  /** Calls back on every change, and once the live connection is (back) up. */
  listen(onChange: () => void, onLive: (live: boolean) => void): () => void
}

type Row = Record<string, unknown>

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
        lastMine: r.last_mine === true,
        lastAt: r.last_at as string | null,
        unread: Number(r.unread),
      }))
    },
    messages: async (chatId, before) => {
      let q = db
        .from('message')
        .select('id, sender_id, body, created_at')
        .eq('conversation_id', chatId)
        .eq('kind', 'text')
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
      return (data as Row[])
        .map((r) => ({
          id: String(r.id),
          mine: r.sender_id === me,
          body: String(r.body),
          at: String(r.created_at),
        }))
        .reverse()
    },
    send: async (chatId, id, body) => {
      const { error } = await db.rpc('send_message', {
        p_conversation: chatId,
        p_id: id,
        p_body: body,
      })
      if (!error) return 'sent'
      if (error.code === '54000') return 'too-many'
      return error.code === '42501' ? 'closed' : 'failed'
    },
    markRead: async (chatId) => {
      await db.rpc('mark_read', { conv: chatId })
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
