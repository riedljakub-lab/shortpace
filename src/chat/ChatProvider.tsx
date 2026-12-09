import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Chat } from '../data/chatDesk'
import { useData } from '../data/dataContext'
import { ChatContext } from './chatContext'

/** Without a live connection we look for news this often (only while the tab is visible). */
const POLL_MS = 20_000

/** Keeps the chat list fresh. Rebuilt per person by DataGate, so chats never mix. */
export function ChatProvider({ children }: { children: ReactNode }) {
  const { source } = useData()
  const desk = source.chat
  const [chats, setChats] = useState<Chat[] | null>(desk ? null : [])
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)
  const running = useRef<Promise<void> | null>(null)
  const again = useRef(false)
  const mounted = useRef(true)

  const refresh = useCallback(async () => {
    if (!desk) return
    // Ten messages at once need one more look, not ten.
    if (running.current) {
      again.current = true
      return running.current
    }
    const look = async () => {
      do {
        again.current = false
        const next = await desk.chats().catch(() => null)
        if (!mounted.current) return
        setFailed(next === null)
        if (next) setChats(next) // unreachable: keep showing what we have
        setVersion((v) => v + 1)
      } while (again.current)
    }
    running.current = look().finally(() => {
      running.current = null
    })
    return running.current
  }, [desk])

  useEffect(() => {
    mounted.current = true
    if (!desk) return
    let live = false
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    void refresh()
    const stop = desk.listen(
      () => void refresh(),
      (up) => {
        // Anything sent while we were disconnected is picked up here.
        if (up && !live) void refresh()
        live = up
      },
    )
    const timer = setInterval(() => {
      if (!live) onVisible()
    }, POLL_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      mounted.current = false
      stop()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [desk, refresh])

  const value = useMemo(
    () => ({ chats, failed, version, refresh, desk }),
    [chats, failed, version, refresh, desk],
  )
  return <ChatContext value={value}>{children}</ChatContext>
}
