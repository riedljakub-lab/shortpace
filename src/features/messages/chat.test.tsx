import type { SupabaseClient } from '@supabase/supabase-js'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../../auth/authContext'
import { badge, unreadIn } from '../../chat/chatContext'
import { ChatProvider } from '../../chat/ChatProvider'
import {
  CHAT_PAGE,
  createChatDesk,
  type Chat,
  type ChatDesk,
  type Message,
} from '../../data/chatDesk'
import { DataContext } from '../../data/dataContext'
import type { DataSource } from '../../data/dataSource'
import { AppShell } from '../../layout/AppShell'
import { ChatPage } from './ChatPage'
import { chatTime } from './chatText'
import { MessagesPage } from './MessagesPage'

const chat = (over: Partial<Chat> = {}): Chat => ({
  id: 'x',
  iAmCoach: false,
  otherId: 'c',
  otherName: 'Cora',
  active: true,
  lastBody: 'hi',
  lastVoice: false,
  lastMine: false,
  lastAt: '2026-11-30T10:00:00Z',
  unread: 0,
  ...over,
})
const msg = (n: number, over: Partial<Message> = {}): Message => ({
  id: `m${n}`,
  mine: false,
  body: `text ${n}`,
  at: `2026-11-30T10:00:${String(n % 60).padStart(2, '0')}Z`,
  ...over,
})

function makeDesk(chats: Chat[], messages: Message[] = []) {
  let change: () => void = () => undefined
  let live: (up: boolean) => void = () => undefined
  const stop = vi.fn()
  const state = { chats, messages }
  const desk = {
    chats: vi.fn(async () => state.chats),
    messages: vi.fn<ChatDesk['messages']>(async () => state.messages),
    send: vi.fn<ChatDesk['send']>(async () => 'sent'),
    sendVoice: vi.fn<ChatDesk['sendVoice']>(async () => 'sent'),
    react: vi.fn<ChatDesk['react']>(async () => true),
    voice: vi.fn<ChatDesk['voice']>(async () => 'failed'),
    markRead: vi.fn<ChatDesk['markRead']>(async () => undefined),
    listen: vi.fn((c: () => void, l: (up: boolean) => void) => {
      change = c
      live = l
      return stop
    }),
  } satisfies ChatDesk
  return {
    ...desk,
    desk,
    state,
    stop,
    news: () => act(async () => change()),
    online: (up: boolean) => act(async () => live(up)),
  }
}

function app(desk: ChatDesk | null, path: string, isCoach = false) {
  const auth: AuthContextValue = {
    status: desk ? 'in' : 'out',
    userId: 'me',
    account: desk ? { id: 'me', nickname: 'Me', realName: 'Me', isCoach } : null,
    retry: () => undefined,
    logIn: async () => null,
    logOut: async () => null,
    deleteAccount: async () => null,
    createAccount: async () => ({ error: null }),
    signUp: async () => ({ error: null, needsConfirmation: false }),
    resendConfirmation: async () => null,
    sendReset: async () => null,
    recovering: false,
    setNewPassword: async () => null,
    leaveOnboarding: () => undefined,
    nicknameFree: async () => true,
  }
  const source = { kind: desk ? 'account' : 'browser', chat: desk } as DataSource
  return (
    <AuthContext value={auth}>
      <DataContext value={{ source, reload: () => undefined }}>
        <ChatProvider>
          <MemoryRouter initialEntries={[path]}>
            <Link to="/messages/y">jump to y</Link>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<p>plan</p>} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="messages/:chatId" element={<ChatPage />} />
                <Route path="coach/messages" element={<MessagesPage asCoach />} />
                <Route path="coach/messages/:chatId" element={<ChatPage asCoach />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ChatProvider>
      </DataContext>
    </AuthContext>
  )
}
const open = async (desk: ChatDesk | null, path: string, isCoach = false) => {
  const view = render(app(desk, path, isCoach))
  await act(async () => undefined)
  return view
}
const visible = (v: 'visible' | 'hidden') =>
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(v)
const back = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')))
const write = (text: string) =>
  fireEvent.change(screen.getByLabelText('Your message'), { target: { value: text } })
const send = () => act(async () => fireEvent.click(screen.getByRole('button', { name: 'Send' })))
const log = () => screen.getByRole('log')

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the badge', () => {
  it('counts one side and stops at 99+', () => {
    const chats = [chat({ unread: 2 }), chat({ unread: 5, iAmCoach: true }), chat({ unread: 1 })]
    expect(unreadIn(chats, false)).toBe(3)
    expect(unreadIn(chats, true)).toBe(5)
    expect(unreadIn(null, true)).toBe(0)
    expect([1, 99, 100, 5000].map(badge)).toEqual(['1', '99', '99+', '99+'])
  })
  it('shows in both menus, and not when there is nothing', async () => {
    const d = makeDesk([chat({ unread: 120 })])
    await open(d.desk, '/')
    const links = screen.getAllByRole('link', {
      name: 'Messages, 99+ unread',
    })
    expect(links).toHaveLength(2)
    d.state.chats = [chat()]
    await d.news()
    expect(screen.queryByText('99+')).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Messages' })).toHaveLength(2)
  })
  it('a coach in runner mode sees that a trainee wrote, and the other way round', async () => {
    const d = makeDesk([chat({ unread: 3, iAmCoach: true })])
    const { unmount } = await open(d.desk, '/', true)
    // On the Coach tab in both menus, and not on the runner's own Messages.
    expect(
      screen.getAllByRole('link', { name: 'Coach, switch to coach mode, 3 unread' }),
    ).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Messages' })).toHaveLength(2)
    unmount()
    await open(d.desk, '/coach/messages', true)
    // No runner chosen: the Squad button leads on to the plans, also from here.
    for (const l of screen.getAllByRole('link', { name: 'Squad' })) {
      expect(l).toHaveAttribute('href', '/coach/plan')
      expect(l).not.toHaveAttribute('aria-disabled')
    }
    expect(screen.getAllByRole('link', { name: 'My stats, switch to runner' })).toHaveLength(2)
    // Both menus say it; the bar has no icon for the section you're on.
    expect(screen.getAllByRole('link', { name: 'Messages, 3 unread' })).toHaveLength(2)
    expect(screen.queryByRole('link', { name: /^Go to messages/ })).not.toBeInTheDocument()
  })
})

describe('the chat list', () => {
  it('shows only the side you are on', async () => {
    const d = makeDesk([
      chat({ otherName: 'My coach' }),
      chat({ id: 'y', iAmCoach: true, otherName: 'My trainee' }),
    ])
    const { unmount } = await open(d.desk, '/messages')
    expect(screen.getByText('My coach')).toBeInTheDocument()
    expect(screen.queryByText('My trainee')).not.toBeInTheDocument()
    unmount()
    await open(d.desk, '/coach/messages', true)
    expect(screen.getByRole('link', { name: /My trainee/ })).toHaveAttribute(
      'href',
      '/coach/messages/y',
    )
    expect(screen.queryByText('My coach')).not.toBeInTheDocument()
  })
  it('shows who wrote last, an ended chat and a former coach', async () => {
    await open(
      makeDesk([
        chat({ lastMine: true, lastBody: 'see you' }),
        chat({ id: 'y', active: false, otherName: null, lastBody: null, lastAt: null }),
      ]).desk,
      '/messages',
    )
    expect(screen.getByText('You: see you')).toBeInTheDocument()
    expect(screen.getByText('Former coach · ended')).toBeInTheDocument()
    expect(screen.getByText('No messages')).toBeInTheDocument() // not "Say hello" in an ended chat
  })
  it('an unreachable server is not "no messages", and Try again works', async () => {
    const d = makeDesk([chat()])
    d.chats.mockRejectedValueOnce(new Error('down'))
    await open(d.desk, '/messages')
    expect(screen.getByRole('alert')).toHaveTextContent('can’t reach')
    expect(screen.queryByText('No messages yet')).not.toBeInTheDocument()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })))
    expect(screen.getByText('Cora')).toBeInTheDocument()
  })
  it('an empty list that can no longer be checked does not claim "no messages"', async () => {
    const d = makeDesk([])
    await open(d.desk, '/messages')
    expect(screen.getByText('No messages yet')).toBeInTheDocument()
    d.chats.mockRejectedValueOnce(new Error('down'))
    await d.news()
    expect(screen.queryByText('No messages yet')).not.toBeInTheDocument()
  })
  it('keeps the list when a later refresh fails', async () => {
    const d = makeDesk([chat()])
    await open(d.desk, '/messages')
    d.chats.mockRejectedValueOnce(new Error('down'))
    await d.news()
    expect(screen.getByText('Cora')).toBeInTheDocument()
  })
})

describe('staying up to date', () => {
  it('stops listening when the person changes or leaves', async () => {
    const d = makeDesk([chat()])
    const { unmount } = await open(d.desk, '/')
    unmount()
    expect(d.stop).toHaveBeenCalledTimes(1)
  })
  it('ten changes at once ask once more, not ten times', async () => {
    const d = makeDesk([chat()])
    await open(d.desk, '/')
    let free: (c: Chat[]) => void = () => undefined
    d.chats.mockClear()
    d.chats.mockImplementationOnce(() => new Promise((r) => (free = r)))
    for (let i = 0; i < 10; i++) await d.news()
    expect(d.chats).toHaveBeenCalledTimes(1)
    await act(async () => free([chat()]))
    expect(d.chats).toHaveBeenCalledTimes(2)
  })
  it('looks again after a lost connection comes back, and when you return to the tab', async () => {
    const d = makeDesk([chat()])
    await open(d.desk, '/')
    await d.online(true)
    const before = d.chats.mock.calls.length
    await d.online(false)
    await d.online(true)
    expect(d.chats).toHaveBeenCalledTimes(before + 1)
    await back()
    expect(d.chats).toHaveBeenCalledTimes(before + 2)
  })
  it('without a live connection it looks every 20 seconds, with one it does not', async () => {
    vi.useFakeTimers()
    const d = makeDesk([chat()])
    await open(d.desk, '/')
    d.chats.mockClear()
    await act(async () => vi.advanceTimersByTimeAsync(20_000))
    expect(d.chats).toHaveBeenCalledTimes(1)
    await d.online(true)
    d.chats.mockClear()
    await act(async () => vi.advanceTimersByTimeAsync(60_000))
    expect(d.chats).not.toHaveBeenCalled()
  })
  it('a late answer after leaving changes nothing', async () => {
    const d = makeDesk([chat()])
    let late: (c: Chat[]) => void = () => undefined
    d.chats.mockImplementationOnce(() => new Promise((r) => (late = r)))
    const { unmount } = await open(d.desk, '/')
    unmount()
    await act(async () => late([chat({ unread: 9 })]))
    expect(d.chats).toHaveBeenCalledTimes(1)
  })
})

describe('reading a chat', () => {
  it('shows messages as plain text, with who wrote them', async () => {
    const d = makeDesk([chat()], [msg(1, { body: '<b>bold</b>\nline' }), msg(2, { mine: true })])
    await open(d.desk, '/messages/x')
    expect(within(log()).getByText(/<b>bold<\/b>/)).toHaveTextContent('Cora: <b>bold</b> line')
    expect(within(log()).getByText(/text 2/)).toHaveTextContent('You: text 2')
    expect(log().querySelector('b')).toBeNull()
  })
  it('puts an emoji where you type', async () => {
    const d = makeDesk([chat()])
    await open(d.desk, '/messages/x')
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'Great run' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add emoji' }))
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Emoji' })).getByRole('button', { name: '🔥' }),
    )
    expect(screen.getByLabelText('Your message')).toHaveValue('Great run🔥')
    // Picking keeps it open for more; a tap anywhere else closes it.
    fireEvent.pointerUp(screen.getByLabelText('Your message'))
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: 'Emoji' })).not.toBeInTheDocument(),
    )
  })
  it('reacts to a message sent to you, changes it and takes it back', async () => {
    const d = makeDesk([chat()], [msg(1), msg(2, { mine: true, reaction: '👍' })])
    await open(d.desk, '/messages/x')
    // Your own message shows what the other person thought of it, with no button.
    expect(within(log()).getByRole('img', { name: 'Cora reacted 👍' })).toBeInTheDocument()
    expect(within(log()).getAllByRole('button', { name: 'React' })).toHaveLength(1)
    fireEvent.click(within(log()).getByRole('button', { name: 'React' }))
    fireEvent.click(within(log()).getByRole('button', { name: '💪' }))
    expect(d.react).toHaveBeenCalledWith('m1', '💪')
    expect(await within(log()).findByRole('img', { name: 'You reacted 💪' })).toBeInTheDocument()
    fireEvent.click(within(log()).getByRole('button', { name: 'Change reaction' }))
    fireEvent.click(within(log()).getByRole('button', { name: '💪' }))
    expect(d.react).toHaveBeenLastCalledWith('m1', null)
    await waitFor(() =>
      expect(within(log()).queryByRole('img', { name: 'You reacted 💪' })).not.toBeInTheDocument(),
    )
  })
  it('puts a refused reaction back and says so', async () => {
    const d = makeDesk([chat()], [msg(1)])
    d.react.mockResolvedValueOnce(false)
    await open(d.desk, '/messages/x')
    fireEvent.click(within(log()).getByRole('button', { name: 'React' }))
    fireEvent.click(within(log()).getByRole('button', { name: '❤️' }))
    expect(await screen.findByText(/That reaction didn’t go through/)).toBeInTheDocument()
    expect(within(log()).queryByRole('img', { name: /reacted/ })).not.toBeInTheDocument()
  })
  it('adds live messages once, in order', async () => {
    const d = makeDesk([chat()], [msg(1)])
    await open(d.desk, '/messages/x')
    d.state.messages = [msg(1), msg(2)]
    await d.news()
    await d.news()
    expect(
      within(log())
        .getAllByText(/text \d/)
        .map((e) => e.textContent),
    ).toEqual(['Cora: text 1', 'Cora: text 2'])
  })
  it('marks as read what is on screen, and not while the tab is hidden', async () => {
    const d = makeDesk([chat({ unread: 1 })], [msg(1)])
    const spy = visible('hidden')
    await open(d.desk, '/messages/x')
    expect(d.markRead).not.toHaveBeenCalled()
    spy.mockReturnValue('visible')
    await back()
    expect(d.markRead).toHaveBeenCalledWith('x')
  })
  it('marks a message that arrives while the one before is being marked', async () => {
    const d = makeDesk([chat({ unread: 1 })], [msg(1)])
    await open(d.desk, '/messages/x')
    d.markRead.mockClear()
    d.state.chats = [chat({ unread: 1, lastAt: '2026-11-30T10:05:00Z' })]
    await d.news()
    expect(d.markRead).toHaveBeenCalledTimes(1)
  })
  it('never loops when marking fails', async () => {
    const d = makeDesk([chat({ unread: 1 })], [msg(1)])
    d.markRead.mockRejectedValue(new Error('down'))
    await open(d.desk, '/messages/x')
    for (let i = 0; i < 5; i++) await d.news()
    expect(d.markRead).toHaveBeenCalledTimes(1)
  })
  it('does not mark a chat that could not be loaded, and nothing without news', async () => {
    const d = makeDesk([chat({ unread: 1 })])
    d.messages.mockRejectedValue(new Error('down'))
    const { unmount } = await open(d.desk, '/messages/x')
    expect(screen.getByText(/can’t load this chat/)).toBeInTheDocument()
    expect(d.markRead).not.toHaveBeenCalled()
    unmount()
    const quiet = makeDesk([chat()], [msg(1)])
    await open(quiet.desk, '/messages/x')
    expect(quiet.markRead).not.toHaveBeenCalled()
  })
  it('loads earlier messages before the oldest one, then stops offering', async () => {
    const page = Array.from({ length: CHAT_PAGE }, (_, i) => msg(100 + i))
    const d = makeDesk([chat()], page)
    await open(d.desk, '/messages/x')
    d.messages.mockResolvedValueOnce([msg(1), msg(2)])
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Earlier messages' })))
    expect(d.messages).toHaveBeenLastCalledWith('x', page[0])
    const texts = within(log()).getAllByText(/text \d/)
    expect(texts).toHaveLength(CHAT_PAGE + 2)
    expect(texts.slice(0, 3).map((t) => t.textContent)).toEqual([
      'Cora: text 1',
      'Cora: text 2',
      'Cora: text 100',
    ])
    expect(screen.queryByRole('button', { name: 'Earlier messages' })).not.toBeInTheDocument()
  })
  it('more than a page of news leaves no hole in the middle', async () => {
    const d = makeDesk([chat()], [msg(1)])
    await open(d.desk, '/messages/x')
    d.state.messages = Array.from({ length: CHAT_PAGE }, (_, i) => msg(200 + i))
    await d.news()
    expect(screen.queryByText(/text 1$/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Earlier messages' })).toBeInTheDocument()
  })
  it('an unknown chat, or one from the other side, is not available', async () => {
    const d = makeDesk([chat({ iAmCoach: true })], [msg(1)])
    const { unmount } = await open(d.desk, '/messages/x')
    expect(screen.getByText('This chat isn’t available')).toBeInTheDocument()
    expect(d.messages).not.toHaveBeenCalled()
    unmount()
    await open(null, '/messages/x')
    expect(screen.getByText('This chat isn’t available')).toBeInTheDocument()
  })
  it('a coach loses the chat the moment coaching ends', async () => {
    const d = makeDesk([chat({ iAmCoach: true })], [msg(1)])
    await open(d.desk, '/coach/messages/x', true)
    d.state.chats = []
    await d.news()
    expect(screen.queryByText(/text 1/)).not.toBeInTheDocument()
    expect(screen.getByText('This chat isn’t available')).toBeInTheDocument()
  })
  it('an ended chat can be read, not written in', async () => {
    await open(makeDesk([chat({ active: false })], [msg(1)]).desk, '/messages/x')
    expect(screen.getByText(/text 1/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Your message')).not.toBeInTheDocument()
  })
  it('switching chats carries nothing over, not even a late answer', async () => {
    const d = makeDesk([chat(), chat({ id: 'y', otherName: 'Yara' })], [msg(1)])
    await open(d.desk, '/messages/x')
    write('secret for Cora')
    let late: (m: Message[]) => void = () => undefined
    d.messages.mockImplementationOnce(() => new Promise((r) => (late = r)))
    await d.news()
    d.state.messages = [msg(7, { body: 'from Yara' })]
    await act(async () => fireEvent.click(screen.getByText('jump to y')))
    await act(async () => late([msg(8, { body: 'late from Cora' })]))
    expect(screen.getByLabelText('Your message')).toHaveValue('')
    expect(screen.getByText(/from Yara/)).toBeInTheDocument()
    expect(screen.queryByText(/Cora/)).not.toBeInTheDocument()
  })
})

describe('writing', () => {
  it('sends trimmed text, clears the box and looks for news', async () => {
    const d = makeDesk([chat()], [])
    await open(d.desk, '/messages/x')
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    write('  hello \n')
    d.chats.mockClear()
    await send()
    expect(d.send).toHaveBeenCalledWith('x', expect.any(String), 'hello')
    expect(screen.getByLabelText('Your message')).toHaveValue('')
    expect(d.chats).toHaveBeenCalledTimes(1)
  })
  it('"Adjust" on the plan starts the message; you finish it, nothing is sent by itself', async () => {
    const d = makeDesk([chat()], [])
    const draft = 'About Wed 2 Dec, Easy run 8 km: '
    await open(d.desk, `/messages/x?${new URLSearchParams({ draft })}`)
    const box = screen.getByLabelText('Your message')
    expect(box).toHaveValue(draft)
    expect(box).toHaveFocus()
    expect(d.send).not.toHaveBeenCalled()
  })
  it('a planted draft is cut to 300 characters', async () => {
    const d = makeDesk([chat()], [])
    await open(d.desk, `/messages/x?${new URLSearchParams({ draft: 'x'.repeat(5000) })}`)
    expect((screen.getByLabelText('Your message') as HTMLTextAreaElement).value).toHaveLength(300)
  })
  it.each([
    ['too-many', /Wait a while/],
    ['closed', /chat is closed/],
    ['failed', /Your text is still here/],
  ] as const)('%s keeps the text and explains', async (result, text) => {
    const d = makeDesk([chat()])
    d.send.mockResolvedValue(result)
    await open(d.desk, '/messages/x')
    write('keep me')
    await send()
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.getByLabelText('Your message')).toHaveValue('keep me')
  })
  it('a retry is the same message; changed text or the next message is a new one', async () => {
    const d = makeDesk([chat()])
    d.send.mockRejectedValueOnce(new Error('offline'))
    await open(d.desk, '/messages/x')
    write('one')
    await send()
    await send()
    write('one')
    d.send.mockResolvedValueOnce('failed')
    await send()
    write('two')
    await send()
    const ids = d.send.mock.calls.map(([, id]) => id)
    expect(ids[1]).toBe(ids[0])
    expect(new Set(ids).size).toBe(3)
  })
  it('a double press sends once', async () => {
    const d = makeDesk([chat()])
    await open(d.desk, '/messages/x')
    write('once')
    const form = screen.getByLabelText('Your message').closest('form') as HTMLFormElement
    await act(async () => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    expect(d.send).toHaveBeenCalledTimes(1)
  })
  it('refuses 4001 characters before asking the server', async () => {
    const d = makeDesk([chat()])
    await open(d.desk, '/messages/x')
    write('x'.repeat(4001))
    await send()
    expect(screen.getByText(/4001 of 4000/)).toBeInTheDocument()
    expect(d.send).not.toHaveBeenCalled()
    write('x'.repeat(4000))
    await send()
    expect(d.send).toHaveBeenCalledTimes(1)
  })
  it('Enter sends; Shift+Enter, half-typed characters and touch keyboards do not', async () => {
    const d = makeDesk([chat()])
    await open(d.desk, '/messages/x')
    write('hey')
    const box = screen.getByLabelText('Your message')
    const press = (over: object) =>
      act(async () => void fireEvent.keyDown(box, { key: 'Enter', ...over }))
    await press({ shiftKey: true })
    await press({ isComposing: true })
    window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia
    await press({})
    expect(d.send).not.toHaveBeenCalled()
    window.matchMedia = (() => ({ matches: false })) as unknown as typeof window.matchMedia
    await press({})
    expect(d.send).toHaveBeenCalledTimes(1)
  })
})

describe('the chat desk', () => {
  function db(reply: { data?: unknown; error?: { code?: string; message?: string } | null }) {
    const calls: [string, ...unknown[]][] = []
    const q: Record<string, unknown> = {}
    for (const name of ['select', 'eq', 'or', 'order', 'limit']) {
      q[name] = (...args: unknown[]) => (calls.push([name, ...args]), q)
    }
    q.then = (ok: (r: unknown) => unknown) =>
      Promise.resolve({ data: null, error: null, ...reply }).then(ok)
    const rpc = vi.fn(async () => ({ data: null, error: null, ...reply }))
    let status: (s: string) => void = () => undefined
    let event: () => void = () => undefined
    const channel = {
      on: (_t: string, _f: object, cb: () => void) => ((event = cb), channel),
      subscribe: (cb: (s: string) => void) => ((status = cb), channel),
    }
    const removeChannel = vi.fn()
    const client = {
      from: () => q,
      rpc,
      channel: () => channel,
      removeChannel,
    } as unknown as SupabaseClient
    return {
      client,
      calls,
      rpc,
      removeChannel,
      channel,
      status: (s: string) => status(s),
      event: () => event(),
    }
  }
  it('reads one chat, newest page, shown oldest first', async () => {
    const rows = [2, 1].map((n) => ({
      id: `m${n}`,
      sender_id: n === 1 ? 'me' : 'c',
      body: `b${n}`,
      created_at: `t${n}`,
    }))
    const d = db({ data: rows })
    expect(await createChatDesk(d.client, 'me').messages('x')).toEqual([
      { id: 'm1', mine: true, body: 'b1', at: 't1' },
      { id: 'm2', mine: false, body: 'b2', at: 't2' },
    ])
    expect(d.calls).toContainEqual(['eq', 'conversation_id', 'x'])
    expect(d.calls).toContainEqual(['limit', CHAT_PAGE])
    expect(d.calls.some(([n]) => n === 'or')).toBe(false)
  })
  it('earlier pages start before both the time and the id', async () => {
    const d = db({ data: [] })
    await createChatDesk(d.client, 'me').messages('x', { id: 'ID', mine: true, body: '', at: 'T' })
    expect(d.calls).toContainEqual(['or', 'created_at.lt."T",and(created_at.eq."T",id.lt.ID)'])
  })
  it('turns refusals into answers, and failures into errors', async () => {
    const result = (code?: string) =>
      createChatDesk(db({ error: code ? { code } : null }).client, 'me').send('x', 'i', 'b')
    expect(await Promise.all([result(), result('54000'), result('42501'), result('?')])).toEqual([
      'sent',
      'too-many',
      'closed',
      'failed',
    ])
    const broken = createChatDesk(db({ error: { message: 'x' } }).client, 'me')
    await expect(broken.chats()).rejects.toThrow()
    await expect(broken.messages('x')).rejects.toThrow()
  })
  it('reads the list as the database says it', async () => {
    const row = {
      conversation_id: 'x',
      i_am_coach: true,
      other_id: 'o',
      other_nickname: 'N',
      active: false,
      last_body: 'b',
      last_mine: true,
      last_at: 't',
      unread: '3',
    }
    expect(await createChatDesk(db({ data: [row] }).client, 'me').chats()).toEqual([
      {
        id: 'x',
        iAmCoach: true,
        otherId: 'o',
        otherName: 'N',
        active: false,
        lastBody: 'b',
        lastVoice: false,
        lastMine: true,
        lastAt: 't',
        unread: 3,
      },
    ])
  })
  it('listens, reports the connection, and stops', () => {
    const d = db({})
    const onChange = vi.fn()
    const onLive = vi.fn()
    const stop = createChatDesk(d.client, 'me').listen(onChange, onLive)
    d.status('SUBSCRIBED')
    d.status('CHANNEL_ERROR')
    d.event()
    expect(onLive.mock.calls).toEqual([[true], [false]])
    expect(onChange).toHaveBeenCalledTimes(1)
    stop()
    expect(d.removeChannel).toHaveBeenCalledWith(d.channel)
  })
})

it('says when, without a date today', () => {
  const now = new Date(2026, 10, 30, 18)
  const at = (...a: [number, number, number, number, number]) =>
    chatTime(new Date(...a).toISOString(), now)
  expect(at(2026, 10, 30, 9, 5)).toBe('09:05')
  expect(at(2026, 10, 28, 14, 5)).toBe('28 Nov 14:05')
  expect(at(2025, 10, 28, 14, 5)).toBe('28 Nov 2025 14:05')
  expect(chatTime('nonsense')).toBe('')
})
