import { createContext, useContext } from 'react'
import type { Chat, ChatDesk } from '../data/chatDesk'

export interface ChatContextValue {
  /** null = not loaded yet. Always empty when logged out. */
  chats: Chat[] | null
  failed: boolean
  /** Goes up whenever something changed: open threads then look for new messages. */
  version: number
  refresh: () => Promise<void>
  desk: ChatDesk | null
}
export const ChatContext = createContext<ChatContextValue>({
  chats: [],
  failed: false,
  version: 0,
  refresh: async () => undefined,
  desk: null,
})
export const useChat = () => useContext(ChatContext)

export const unreadIn = (chats: Chat[] | null, asCoach: boolean): number =>
  (chats ?? []).filter((c) => c.iAmCoach === asCoach).reduce((sum, c) => sum + c.unread, 0)

export const badge = (n: number): string => (n > 99 ? '99+' : String(n))
