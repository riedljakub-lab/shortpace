import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useChat } from '../../chat/chatContext'
import { CHAT_PAGE, type Chat, type ChatDesk, type Message } from '../../data/chatDesk'
import { Button } from '../../ui/Button'
import { TextArea } from '../../ui/form'
import { Notice } from '../../ui/Notice'
import { newRunId as newId } from '../log/runDraft'
import { chatName, chatTime, SEND_PROBLEM } from './chatText'
import { useRecorder } from './useRecorder'
import { VoiceBubble } from './VoiceBubble'
import { VoiceComposer } from './VoiceComposer'
import { EmojiButton, Reactions } from './Emoji'
import type { Reaction } from '../../config/emoji'

const MAX_LENGTH = 4000

/** Another chat is another page: no draft or message may carry over. */
export function ChatPage({ asCoach = false }: { asCoach?: boolean }) {
  const { chatId = '' } = useParams()
  const { chats, desk, failed, refresh } = useChat()
  const chat = chats?.find((c) => c.id === chatId && c.iAmCoach === asCoach)
  const list = asCoach ? '/coach/messages' : '/messages'
  const back = (
    <Link to={list} className="font-semibold text-accent underline-offset-4 hover:underline">
      All messages
    </Link>
  )
  // A coach has the breadcrumb above, so no second way back.
  if (chat && desk)
    return <Thread key={chat.id} chat={chat} desk={desk} back={asCoach ? null : back} />
  if (failed) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert">We can’t reach the server. Your messages are safe.</p>
        <Button onClick={() => void refresh()}>Try again</Button>
      </div>
    )
  }
  if (chats === null) return <p role="status">Loading…</p>
  return (
    <section className="flex flex-col gap-3">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        This chat isn’t available
      </h1>
      <p>It doesn’t exist, or the coaching has ended.</p>
      <p>{back}</p>
    </section>
  )
}

/** Both lists are oldest first; a message is shown once, wherever it came from. */
function merge(old: Message[], fresh: Message[]): Message[] {
  const ids = new Set(fresh.map((m) => m.id))
  return [...old.filter((m) => !ids.has(m.id)), ...fresh]
}

function Thread({ chat, desk, back }: { chat: Chat; desk: ChatDesk; back: React.ReactNode }) {
  const { version, refresh } = useChat()
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  // "Adjust" on the plan opens the chat with the start of a message about that run.
  const [params] = useSearchParams()
  const draft = params.get('draft')?.slice(0, 300) ?? ''
  const [text, setText] = useState(draft)
  const hasDraft = draft !== ''
  useEffect(() => {
    if (!hasDraft) return
    const box = document.getElementById('chat-text')
    if (box instanceof HTMLTextAreaElement) {
      box.focus()
      box.setSelectionRange(box.value.length, box.value.length)
    }
  }, [hasDraft])
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const recorder = useRecorder()
  const recording = recorder.state.kind !== 'idle'
  // Back from recording: the recording controls are gone, so focus goes to the text box.
  const wasRecording = useRef(false)
  useEffect(() => {
    if (wasRecording.current && !recording) document.getElementById('chat-text')?.focus()
    wasRecording.current = recording
  }, [recording])
  // Coaching ended while recording: the microphone must not stay on behind a closed chat.
  const { discard } = recorder
  useEffect(() => {
    if (!chat.active) discard()
  }, [chat.active, discard])
  const working = useRef(false)
  const loadingOlder = useRef(false)
  // The id of a failed attempt, kept while the text is the same: a retry is the same message.
  const attempt = useRef<{ id: string; body: string } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const shown = useRef<Message[] | null>(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const show = useCallback((next: Message[]) => {
    shown.current = next
    setMessages(next)
  }, [])

  const loadNew = useCallback(async () => {
    const page = await desk.messages(chat.id).catch(() => null)
    if (!mounted.current) return
    setLoadFailed(page === null)
    if (!page) return
    const had = shown.current
    // More than a page arrived while we were away: start over, so there is no hole in between.
    const gap =
      had !== null && page.length === CHAT_PAGE && !page.some((m) => had.some((h) => h.id === m.id))
    if (had === null || gap) setHasMore(page.length === CHAT_PAGE)
    show(had === null || gap ? page : merge(had, page))
  }, [desk, chat.id, show])

  useEffect(() => {
    void loadNew()
  }, [loadNew, version])

  // Seeing it is reading it: when something new is on screen, and when you come back to the tab.
  // `lastAt` matters too: a message arriving while we mark the one before keeps the count the same.
  const { unread, lastAt } = chat
  const onScreen = messages !== null && !loadFailed
  useEffect(() => {
    if (!unread || !onScreen) return
    const markSeen = () => {
      if (document.visibilityState !== 'visible') return
      void desk
        .markRead(chat.id)
        .then(() => refresh())
        .catch(() => undefined)
    }
    markSeen()
    document.addEventListener('visibilitychange', markSeen)
    return () => document.removeEventListener('visibilitychange', markSeen)
  }, [unread, lastAt, onScreen, desk, chat.id, refresh])

  // Stay at the newest message, unless the person scrolled up to read.
  useLayoutEffect(() => {
    if (box.current && follow.current) box.current.scrollTop = box.current.scrollHeight
  }, [messages])

  async function loadOlder() {
    const first = shown.current?.[0]
    if (!first || loadingOlder.current) return
    loadingOlder.current = true
    const height = box.current?.scrollHeight ?? 0
    const page = await desk.messages(chat.id, first).catch(() => null)
    loadingOlder.current = false
    if (!mounted.current) return
    if (!page) {
      setProblem('We couldn’t load earlier messages. Please try again.')
      return
    }
    setProblem(null)
    follow.current = false
    setHasMore(page.length === CHAT_PAGE)
    show(merge(page, shown.current ?? []))
    // Keep looking at the same message while the list grows above it.
    requestAnimationFrame(() => {
      if (box.current) box.current.scrollTop += box.current.scrollHeight - height
    })
  }

  async function handleSend(event?: FormEvent) {
    event?.preventDefault()
    const body = text.trim()
    if (working.current || !body) return
    if (body.length > MAX_LENGTH) {
      setProblem(`That’s too long: ${body.length} of ${MAX_LENGTH} characters.`)
      return
    }
    if (attempt.current?.body !== body) attempt.current = { id: newId(), body }
    working.current = true
    setBusy(true)
    setProblem(null)
    const result = await desk.send(chat.id, attempt.current.id, body).catch(() => 'failed' as const)
    working.current = false
    if (!mounted.current) return
    setBusy(false)
    if (result !== 'sent') {
      setProblem(SEND_PROBLEM[result])
      if (result === 'closed') void refresh()
      return
    }
    attempt.current = null
    follow.current = true
    setText('')
    void refresh()
  }

  /** Puts the emoji where the cursor is, and the cursor after it. */
  function addEmoji(emoji: string) {
    const field = document.getElementById('chat-text')
    const at = field instanceof HTMLTextAreaElement ? field.selectionStart : text.length
    const end = field instanceof HTMLTextAreaElement ? field.selectionEnd : text.length
    const next = text.slice(0, at) + emoji + text.slice(end)
    setText(next)
    setProblem(null)
    requestAnimationFrame(() => {
      if (!(field instanceof HTMLTextAreaElement)) return
      field.focus()
      field.setSelectionRange(at + emoji.length, at + emoji.length)
    })
  }

  /** Shown at once; put back if the server says no. */
  async function react(id: string, reaction: Reaction | null) {
    const before = shown.current?.find((m) => m.id === id)?.reaction
    const set = (r: Reaction | null | undefined) =>
      show(
        (shown.current ?? []).map((m) => {
          if (m.id !== id) return m
          const next = { ...m }
          delete next.reaction
          if (r) next.reaction = r
          return next
        }),
      )
    set(reaction)
    const ok = await desk.react(id, reaction).catch(() => false)
    if (!mounted.current || ok) return
    set(before)
    setProblem('That reaction didn’t go through. Try again.')
  }

  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends on a computer; on a touch keyboard it makes a new line.
    const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || touch) return
    event.preventDefault()
    void handleSend()
  }

  return (
    <section className="flex max-w-2xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="min-w-0 font-display text-3xl font-bold tracking-tight break-all sm:text-4xl">
          {chatName(chat)}
        </h1>
        {back}
      </div>

      {messages === null && !loadFailed ? <p role="status">Loading…</p> : null}
      {loadFailed ? (
        <div className="flex flex-col items-start gap-3">
          <p role="alert">
            We can’t load {messages ? 'new messages' : 'this chat'} right now. Nothing is lost.
          </p>
          <Button onClick={() => void loadNew()}>Try again</Button>
        </div>
      ) : null}

      {messages ? (
        <div
          ref={box}
          role="log"
          aria-label={`Messages with ${chatName(chat)}`}
          // A scrollable box must be reachable by keyboard, or its older messages are not.
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          onScroll={(e) => {
            const el = e.currentTarget
            follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
          }}
          className="flex max-h-[55svh] min-h-40 flex-col gap-2 overflow-y-auto rounded-lg border border-hairline bg-paper p-3"
        >
          {hasMore ? (
            <div className="text-center">
              <Button variant="ghost" onClick={() => void loadOlder()}>
                Earlier messages
              </Button>
            </div>
          ) : null}
          {messages.length ? null : <p className="m-auto text-muted">No messages yet.</p>}
          {messages.map((m) => (
            <div
              key={m.id}
              className={`max-w-[85%] rounded-2xl px-4 py-2 ${
                m.mine ? 'self-end bg-accent text-on-accent' : 'self-start bg-surface'
              }`}
            >
              <div className="wrap-anywhere whitespace-pre-wrap">
                <span className="sr-only">{m.mine ? 'You: ' : `${chatName(chat)}: `}</span>
                {m.voice ? <VoiceBubble message={m} desk={desk} /> : m.body}
              </div>
              <p className={`text-xs ${m.mine ? 'text-right' : 'text-muted'}`}>{chatTime(m.at)}</p>
              <Reactions
                reaction={m.reaction}
                mine={m.mine}
                canReact={chat.active}
                other={chatName(chat)}
                onReact={(r) => void react(m.id, r)}
              />
            </div>
          ))}
        </div>
      ) : null}

      <div role="alert" className="empty:hidden">
        {problem ? <Notice tone="warning">{problem}</Notice> : null}
        {recorder.state.kind === 'idle' && recorder.state.problem ? (
          <Notice tone="warning">{recorder.state.problem}</Notice>
        ) : null}
      </div>
      {chat.active && recording ? (
        <VoiceComposer
          recorder={recorder}
          listener={chatName(chat)}
          onSend={async (id, blob, seconds) => {
            const result = await desk.sendVoice(chat.id, id, blob, seconds)
            if (result === 'closed') void refresh()
            return result
          }}
          onSent={() => {
            follow.current = true
            void refresh()
          }}
        />
      ) : chat.active ? (
        <form onSubmit={(e) => void handleSend(e)} className="flex flex-col gap-3">
          <TextArea
            id="chat-text"
            label="Your message"
            rows={2}
            value={text}
            readOnly={busy}
            onChange={(e) => {
              setText(e.target.value)
              setProblem(null)
            }}
            onKeyDown={handleKey}
          />
          <div className="flex flex-wrap gap-3">
            <EmojiButton onPick={addEmoji} disabled={busy} />
            <Button
              type="submit"
              variant="cta"
              disabled={busy || !text.trim()}
              className="disabled:opacity-50"
            >
              {busy ? 'Sending…' : 'Send'}
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setProblem(null)
                void recorder.start()
              }}
            >
              Record voice
            </Button>
          </div>
        </form>
      ) : (
        <Notice>This coaching has ended. You can still read the chat, but not write in it.</Notice>
      )}
    </section>
  )
}
