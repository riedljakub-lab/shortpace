import type { SupabaseClient } from '@supabase/supabase-js'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../../auth/authContext'
import { ChatContext } from '../../chat/chatContext'
import { VOICE, VOICE_TYPES } from '../../config/voice'
import { createChatDesk, type Chat, type ChatDesk, type Message } from '../../data/chatDesk'
import { ChatPage } from './ChatPage'
import { voiceExpired, voiceLength } from './chatText'
import { MessagesPage } from './MessagesPage'

// ---- a pretend microphone ----
let tracks: { stop: ReturnType<typeof vi.fn>; end: () => void }[] = []
let recorders: FakeRecorder[] = []
let supported: string[] = []
let bytes = 1000
/** Real browsers finish a moment after stop(). */
let finishLater: (() => void)[] | null = null
class FakeRecorder {
  static isTypeSupported = (t: string) => supported.includes(t)
  state = 'inactive'
  ondataavailable: (e: { data: Blob }) => void = () => undefined
  onstop: () => void = () => undefined
  options: { mimeType: string; audioBitsPerSecond: number }
  constructor(_mic: unknown, options: { mimeType: string; audioBitsPerSecond: number }) {
    this.options = options
    recorders.push(this)
  }
  start() {
    this.state = 'recording'
  }
  stop() {
    this.state = 'inactive'
    const finish = () => {
      this.ondataavailable({ data: new Blob([new Uint8Array(bytes)]) })
      this.onstop()
    }
    if (finishLater) finishLater.push(finish)
    else finish()
  }
}
const mic = () => {
  let ended: () => void = () => undefined
  const track = {
    stop: vi.fn(),
    end: () => ended(),
    addEventListener: (_: string, f: () => void) => (ended = f),
  }
  tracks.push(track)
  return { getTracks: () => [track], getAudioTracks: () => [track] }
}
const getUserMedia = vi.fn<(c: object) => Promise<unknown>>()
const micsOn = () => tracks.filter((t) => !t.stop.mock.calls.length).length
const made: string[] = []
const revoked: string[] = []
let now = 0

beforeEach(() => {
  tracks = []
  recorders = []
  supported = [...VOICE_TYPES]
  bytes = 1000
  finishLater = null
  now = 0
  made.length = 0
  revoked.length = 0
  refresh.mockClear()
  getUserMedia.mockReset().mockImplementation(async () => mic())
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
  URL.createObjectURL = () => {
    made.push(`blob:${made.length}`)
    return made.at(-1) as string
  }
  URL.revokeObjectURL = (u) => void revoked.push(u)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const chat = (over: Partial<Chat> = {}): Chat => ({
  id: 'x',
  iAmCoach: false,
  otherId: 'c',
  otherName: 'Cora',
  active: true,
  lastBody: null,
  lastVoice: true,
  lastMine: false,
  lastAt: '2026-11-30T10:00:00Z',
  unread: 0,
  ...over,
})
const voiceMsg = (over: Partial<Message> = {}): Message => ({
  id: 'm',
  mine: false,
  body: '',
  at: new Date().toISOString(),
  voice: { path: 'x/m', seconds: 75, deleted: false },
  ...over,
})
function makeDesk(messages: Message[] = []) {
  return {
    chats: async () => [],
    messages: async () => messages,
    send: vi.fn<ChatDesk['send']>(async () => 'sent'),
    sendVoice: vi.fn<ChatDesk['sendVoice']>(async () => 'sent'),
    react: vi.fn<ChatDesk['react']>(async () => true),
    voice: vi.fn<ChatDesk['voice']>(async () => new Blob(['sound'])),
    markRead: async () => undefined,
    listen: () => () => undefined,
  } satisfies ChatDesk
}
const refresh = vi.fn(async () => undefined)
const ui = (desk: ChatDesk, c: Chat) => (
  <ChatContext value={{ chats: [c], failed: false, version: 0, refresh, desk }}>
    <MemoryRouter initialEntries={['/messages/x']}>
      <Routes>
        <Route path="messages" element={<MessagesPage />} />
        <Route path="messages/:chatId" element={<ChatPage />} />
      </Routes>
    </MemoryRouter>
  </ChatContext>
)
async function open(desk: ChatDesk = makeDesk(), c = chat()) {
  const view = render(ui(desk, c))
  await act(async () => undefined)
  return { ...view, change: (next: Chat) => act(async () => view.rerender(ui(desk, next))) }
}
const press = (name: string | RegExp) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })))
async function record(seconds = 12) {
  await press('Record voice')
  now += seconds * 1000
  await press('Stop')
}

describe('recording', () => {
  it('records, lets you listen, sends once, and turns the microphone off', async () => {
    const desk = makeDesk()
    await open(desk)
    await press('Record voice')
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true })
    expect(micsOn()).toBe(1)
    now += 12_000
    await press('Stop')
    expect(micsOn()).toBe(0)
    expect(screen.getByLabelText('Listen before sending')).toHaveAttribute('src', 'blob:0')
    expect(screen.getByText(/Only you and Cora can listen.*90 days/)).toBeInTheDocument()
    await press('Send voice message')
    const [chatId, id, blob, seconds] = desk.sendVoice.mock.calls[0] ?? []
    expect([chatId, seconds, blob?.type]).toEqual(['x', 12, 'audio/mp4'])
    expect(id).toBeTruthy()
    expect(screen.getByLabelText('Your message')).toHaveFocus()
    expect(revoked).toEqual(made)
  })
  it('does not ask for the microphone before you press the button', async () => {
    await open()
    expect(getUserMedia).not.toHaveBeenCalled()
  })
  it('keeps your unsent text while recording', async () => {
    await open()
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'draft' } })
    await record()
    await press('Discard')
    expect(screen.getByLabelText('Your message')).toHaveValue('draft')
  })
  it('stops by itself at 2 minutes, never longer', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    const desk = makeDesk()
    await open(desk)
    await press('Record voice')
    now = 119_900
    await act(async () => vi.advanceTimersByTimeAsync(300))
    expect(screen.getByText('1:59 of 2:00')).toBeInTheDocument()
    now = 123_000
    await act(async () => vi.advanceTimersByTimeAsync(300))
    expect(micsOn()).toBe(0)
    await press('Send voice message')
    expect(desk.sendVoice.mock.calls[0]?.[3]).toBe(120)
  })
  it('a quick tap still counts as one second', async () => {
    const desk = makeDesk()
    await open(desk)
    await record(0.2)
    await press('Send voice message')
    expect(desk.sendVoice.mock.calls[0]?.[3]).toBe(1)
  })
  it.each(['while recording', 'after recording'])('discard %s leaves nothing', async (when) => {
    const desk = makeDesk()
    await open(desk)
    await press('Record voice')
    if (when === 'after recording') await press('Stop')
    await press('Discard')
    expect(micsOn()).toBe(0)
    expect(revoked).toEqual(made)
    expect(screen.queryByLabelText('Listen before sending')).not.toBeInTheDocument()
    expect(desk.sendVoice).not.toHaveBeenCalled()
  })
  it('a discarded recording that finishes late does not come back', async () => {
    finishLater = []
    await open()
    await press('Record voice')
    await press('Discard')
    await act(async () => finishLater?.forEach((f) => f()))
    expect(screen.queryByLabelText('Listen before sending')).not.toBeInTheDocument()
    expect(made).toEqual([])
  })
  it('leaving the chat turns the microphone off', async () => {
    const { unmount } = await open()
    await press('Record voice')
    unmount()
    expect(micsOn()).toBe(0)
  })
  it.each(['leaving', 'cancelling'])(
    '%s while the browser asks turns a late microphone off',
    async (how) => {
      let allow: (m: unknown) => void = () => undefined
      getUserMedia.mockImplementation(() => new Promise((r) => (allow = r)))
      const { unmount } = await open()
      await press('Record voice')
      if (how === 'leaving') unmount()
      else await press('Cancel')
      await act(async () => allow(mic()))
      expect(micsOn()).toBe(0)
      expect(recorders).toHaveLength(0)
    },
  )
  it('coaching that ends while recording turns the microphone off', async () => {
    const { change } = await open()
    await press('Record voice')
    await change(chat({ active: false }))
    expect(micsOn()).toBe(0)
    expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument()
  })
  it('an unplugged microphone keeps what was recorded', async () => {
    await open()
    await press('Record voice')
    now += 5000
    await act(async () => tracks[0]?.end())
    expect(screen.getByText('Your voice message (0:05)')).toBeInTheDocument()
  })
  it.each([
    ['NotAllowedError', /Allow it in the address bar/],
    ['NotFoundError', /couldn’t find a microphone/],
    ['NotReadableError', /Another app/],
    ['Whatever', /Recording didn’t work/],
  ])('%s explains, and writing still works', async (name, text) => {
    getUserMedia.mockRejectedValue(Object.assign(new Error('x'), { name }))
    await open()
    await press('Record voice')
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.getByLabelText('Your message')).toBeInTheDocument()
  })
  it('a browser that cannot record says so without asking for the microphone', async () => {
    supported = []
    await open()
    await press('Record voice')
    expect(screen.getByText(/can’t record/)).toBeInTheDocument()
    expect(getUserMedia).not.toHaveBeenCalled()
  })
  it('uses the first format the browser knows', async () => {
    supported = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus']
    const desk = makeDesk()
    await open(desk)
    await record()
    expect(recorders[0]?.options).toEqual({
      mimeType: 'audio/webm;codecs=opus',
      audioBitsPerSecond: 32_000,
    })
    await press('Send voice message')
    expect(desk.sendVoice.mock.calls[0]?.[2].type).toBe('audio/webm')
  })
  it.each([
    [0, /heard nothing/],
    [VOICE.maxBytes + 1, /too large/],
  ])('%s bytes cannot be sent', async (n, text) => {
    bytes = n
    await open()
    await record()
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send voice message' })).not.toBeInTheDocument()
  })
})

describe('sending a recording', () => {
  it.each([
    ['failed', /Your recording is still here/],
    ['too-many', /Wait a while/],
    ['closed', /chat is closed/],
  ] as const)('%s keeps the recording, and a retry is the same message', async (result, text) => {
    const desk = makeDesk()
    desk.sendVoice.mockResolvedValueOnce(result)
    await open(desk)
    await record()
    await press('Send voice message')
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(refresh).toHaveBeenCalledTimes(result === 'closed' ? 1 : 0)
    await press('Send voice message')
    const ids = desk.sendVoice.mock.calls.map(([, id]) => id)
    expect(ids[0]).toBe(ids[1])
  })
  it('a lost connection keeps it too', async () => {
    const desk = makeDesk()
    desk.sendVoice.mockRejectedValueOnce(new Error('offline'))
    await open(desk)
    await record()
    await press('Send voice message')
    expect(screen.getByText(/still here/)).toBeInTheDocument()
  })
  it('a double press sends once; the next recording is another message', async () => {
    const desk = makeDesk()
    await open(desk)
    await record()
    const button = screen.getByRole('button', { name: 'Send voice message' })
    await act(async () => {
      fireEvent.click(button)
      fireEvent.click(button)
    })
    expect(desk.sendVoice).toHaveBeenCalledTimes(1)
    await record()
    await press('Send voice message')
    const ids = desk.sendVoice.mock.calls.map(([, id]) => id)
    expect(new Set(ids).size).toBe(2)
  })
})

describe('listening', () => {
  const player = () => screen.queryByLabelText('Voice message, 1:15')
  it('loads only when you press play, and frees the memory when you leave', async () => {
    const desk = makeDesk([voiceMsg()])
    const { unmount } = await open(desk)
    expect(desk.voice).not.toHaveBeenCalled()
    await press(/Play voice message \(1:15\)/)
    expect(desk.voice).toHaveBeenCalledWith('x/m')
    expect(player()).toHaveAttribute('src', 'blob:0')
    unmount()
    expect(revoked).toEqual(['blob:0'])
  })
  it.each([
    ['older than 90 days', { at: new Date(Date.now() - 90 * 86_400_000 - 1000).toISOString() }],
    ['already deleted', { voice: { path: 'x/m', seconds: 75, deleted: true } }],
  ])('%s says expired', async (_what, over) => {
    const desk = makeDesk([voiceMsg(over)])
    await open(desk)
    expect(screen.getByText('Voice message expired')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Play/ })).not.toBeInTheDocument()
  })
  it('expired on the server counts, whatever this clock says', async () => {
    const desk = makeDesk([voiceMsg()])
    desk.voice.mockResolvedValue('gone')
    await open(desk)
    await press(/Play/)
    expect(screen.getByText('Voice message expired')).toBeInTheDocument()
  })
  it('a lost connection can be tried again', async () => {
    const desk = makeDesk([voiceMsg()])
    desk.voice.mockRejectedValueOnce(new Error('offline'))
    await open(desk)
    await press(/Play/)
    expect(screen.getByText(/couldn’t load it/)).toBeInTheDocument()
    await press(/Play/)
    expect(player()).toBeInTheDocument()
  })
  it('says when this browser cannot play the format', async () => {
    await open(makeDesk([voiceMsg()]))
    await press(/Play/)
    fireEvent.error(player() as HTMLElement)
    expect(screen.getByText(/can’t play/)).toBeInTheDocument()
  })
  it('a late recording after leaving is not kept in memory', async () => {
    const desk = makeDesk([voiceMsg()])
    let late: (b: Blob) => void = () => undefined
    desk.voice.mockImplementation(() => new Promise((r) => (late = r)))
    const { unmount } = await open(desk)
    await press(/Play/)
    unmount()
    await act(async () => late(new Blob(['x'])))
    expect(made).toEqual([])
  })
  it('the list says who sent a voice message', () => {
    render(
      <AuthContext value={{ status: 'in' } as AuthContextValue}>
        <ChatContext
          value={{
            chats: [chat({ lastMine: true })],
            failed: false,
            version: 0,
            refresh,
            desk: null,
          }}
        >
          <MemoryRouter>
            <MessagesPage />
          </MemoryRouter>
        </ChatContext>
      </AuthContext>,
    )
    expect(screen.getByText('You: Voice message')).toBeInTheDocument()
  })
})

describe('the numbers', () => {
  const files = import.meta.glob<string>('/supabase/migrations/*.sql', {
    query: '?raw',
    import: 'default',
    eager: true,
  })
  const sql = Object.values(files).join('\n')
  it('are the same in the app and the database', () => {
    expect(sql).toContain(`interval '${VOICE.keepDays} days'`)
    expect(sql).toContain(`voice_seconds between 1 and ${VOICE.maxSeconds})`)
    expect(sql).toContain(`'voice', false, ${VOICE.maxBytes}, array[`)
    for (const t of VOICE_TYPES) expect(sql).toContain(`'${t.split(';')[0]}'`)
  })
  it('lengths and the last moment', () => {
    expect([1, 59, 60, 75, 120].map(voiceLength)).toEqual(['0:01', '0:59', '1:00', '1:15', '2:00'])
    const m = voiceMsg({ at: '2026-01-01T00:00:00Z' })
    const end = Date.parse('2026-04-01T00:00:00Z')
    expect([end - 1, end].map((t) => voiceExpired(m, t))).toEqual([false, true])
  })
})

describe('the desk', () => {
  function db(upload: unknown, rpcError: unknown = null, download: unknown = {}) {
    const rpc = vi.fn(async () => ({ error: rpcError }))
    const bucket = {
      upload: vi.fn(async () => ({ error: upload })),
      download: vi.fn(async () => download),
    }
    const from = vi.fn(() => bucket)
    return { client: { rpc, storage: { from } } as unknown as SupabaseClient, rpc, bucket, from }
  }
  const blob = new Blob(['x'], { type: 'audio/mp4' })
  const send = (d: ReturnType<typeof db>) =>
    createChatDesk(d.client, 'me').sendVoice('c', 'i', blob, 9)
  it('reads voice messages and the list as the database says it', async () => {
    const row = {
      id: 'm',
      sender_id: 'c',
      body: null,
      created_at: 't',
      kind: 'voice',
      voice_path: 'x/m',
      voice_seconds: 9,
      voice_deleted_at: null,
    }
    const read = async (rows: object[]) => {
      const q: Record<string, unknown> = {}
      for (const name of ['select', 'eq', 'order', 'limit']) q[name] = () => q
      q.then = (ok: (r: unknown) => unknown) =>
        Promise.resolve({ data: rows, error: null }).then(ok)
      const rpc = async () => ({ data: rows, error: null })
      const desk = createChatDesk({ from: () => q, rpc } as unknown as SupabaseClient, 'me')
      return { messages: await desk.messages('x'), chats: await desk.chats() }
    }
    expect((await read([row])).messages).toEqual([
      {
        id: 'm',
        mine: false,
        body: '',
        at: 't',
        voice: { path: 'x/m', seconds: 9, deleted: false },
      },
    ])
    expect((await read([{ ...row, voice_deleted_at: 't' }])).messages[0]?.voice?.deleted).toBe(true)
    const kinds = async (last_kind: string | null) =>
      (await read([{ last_kind }])).chats[0]?.lastVoice
    expect([await kinds('voice'), await kinds('text'), await kinds(null)]).toEqual([
      true,
      false,
      false,
    ])
  })
  it('uploads to the private folder, never over another file, then sends', async () => {
    const d = db(null)
    expect(await send(d)).toBe('sent')
    expect(d.from).toHaveBeenCalledWith('voice')
    expect(d.bucket.upload).toHaveBeenCalledWith('c/i', blob, {
      contentType: 'audio/mp4',
      upsert: false,
    })
    expect(d.rpc).toHaveBeenCalledWith('send_voice', {
      p_conversation: 'c',
      p_id: 'i',
      p_seconds: 9,
    })
  })
  it('no message without an upload', async () => {
    for (const error of [
      { statusCode: '500' },
      { message: 'fetch failed' },
      { statusCode: '413' },
    ]) {
      const d = db(error)
      expect(await send(d)).toBe('failed')
      expect(d.rpc).not.toHaveBeenCalled()
    }
  })
  it('an upload that is already there is a retry', async () => {
    for (const error of [
      { statusCode: '409' },
      { status: 409 },
      { error: 'Duplicate', statusCode: '400' },
    ]) {
      expect(await send(db(error))).toBe('sent')
    }
  })
  it('a refused upload: closed chat or too many', async () => {
    expect(await send(db({ statusCode: '403' }, { code: '42501' }))).toBe('closed')
    expect(await send(db({ statusCode: '403' }, { code: '22023' }))).toBe('too-many')
    expect(await send(db(null, { code: '54000' }))).toBe('too-many')
    expect(await send(db(null, { code: '22023' }))).toBe('failed')
  })
  it('refused or missing means gone, no answer means try again', async () => {
    const get = (download: unknown) =>
      createChatDesk(db(null, null, download).client, 'me').voice('p')
    expect(await get({ data: blob, error: null })).toBe(blob)
    expect(await get({ data: null, error: { statusCode: '404' } })).toBe('gone')
    expect(await get({ data: null, error: { status: 400 } })).toBe('gone')
    expect(await get({ data: null, error: { status: 500 } })).toBe('failed')
    expect(await get({ data: null, error: { message: 'x' } })).toBe('failed')
  })
})
