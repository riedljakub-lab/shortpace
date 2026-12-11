import type { SupabaseClient } from '@supabase/supabase-js'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../../auth/authContext'
import { ChatContext } from '../../chat/chatContext'
import {
  CONSENT_VERSION,
  createInviteDesk,
  type Invite,
  type InviteDesk,
} from '../../data/inviteDesk'
import { DataContext } from '../../data/dataContext'
import type { DataSource } from '../../data/dataSource'
import { AppShell } from '../../layout/AppShell'
import { InviteRunner } from '../coach/InviteRunner'
import { cleanCode, inviteLink, pendingCode, showCode } from './code'
import { InvitePage } from './InvitePage'
import { YourCoach } from './YourCoach'

const CODE = 'K7QM4XPD'
const coach = { nickname: 'Cora', realName: 'Cora Real' }
const makeDesk = (invite: Invite = { status: 'ok', coach }) => ({
  preview: vi.fn<InviteDesk['preview']>(async () => invite),
  accept: vi.fn<InviteDesk['accept']>(async () => 'accepted'),
  myCoach: vi.fn<InviteDesk['myCoach']>(async () => ({
    coachingId: 'k1',
    nickname: 'Olga',
    realName: 'Olga Real',
    shownToSquad: true,
  })),
  squad: vi.fn<InviteDesk['squad']>(async () => []),
  setShownToSquad: vi.fn<InviteDesk['setShownToSquad']>(async () => true),
  create: vi.fn<InviteDesk['create']>(async () => ({
    code: CODE,
    expiresAt: '2026-12-07T10:00:00Z',
  })),
  open: vi.fn<InviteDesk['open']>(async () => []),
  cancel: vi.fn<InviteDesk['cancel']>(async () => true),
  coachingWith: vi.fn<InviteDesk['coachingWith']>(async () => 'k1'),
  end: vi.fn<InviteDesk['end']>(async () => true),
})
const refresh = vi.fn(async () => undefined)
const ACCOUNT = { id: 'me', nickname: 'Me', realName: 'Me', isCoach: false }
function Where() {
  return <output aria-label="where">{useLocation().pathname}</output>
}
const where = () => screen.getByLabelText('where').textContent
function ui(path: string, desk: InviteDesk | null, over: Partial<AuthContextValue> = {}) {
  const auth = {
    status: 'in',
    userId: 'me',
    account: ACCOUNT,
    retry: () => undefined,
    ...over,
  } as AuthContextValue
  return (
    <AuthContext value={auth}>
      <DataContext value={{ source: { invites: desk } as DataSource, reload: () => undefined }}>
        <ChatContext value={{ chats: [], failed: false, version: 0, refresh, desk: null }}>
          <MemoryRouter initialEntries={[path]}>
            <Where />
            <Link to="/invite/OTHERXYZ">other invitation</Link>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<p>plan page</p>} />
                <Route path="login" element={<p>login page</p>} />
                <Route path="onboarding" element={<p>onboarding page</p>} />
                <Route path="invite" element={<InvitePage />} />
                <Route path="invite/:code" element={<InvitePage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ChatContext>
      </DataContext>
    </AuthContext>
  )
}
async function open(path: string, desk: InviteDesk | null, over: Partial<AuthContextValue> = {}) {
  const view = render(ui(path, desk, over))
  await act(async () => undefined)
  return view
}
const press = (name: string | RegExp) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })))
const agree = () => fireEvent.click(screen.getByRole('checkbox'))

beforeEach(() => {
  localStorage.clear()
  refresh.mockClear()
})
afterEach(() => vi.restoreAllMocks())

describe('the accept screen', () => {
  it('says who, what they see and what not, before anything is shared', async () => {
    const desk = makeDesk()
    await open(`/invite/${CODE}`, desk)
    expect(desk.preview).toHaveBeenCalledWith(CODE)
    expect(screen.getByText(/wants to coach you/)).toHaveTextContent('Cora (Cora Real)')
    for (const text of [
      /distance, time, climbing and notes/,
      /birth year and goal/,
      /email and password/,
      /XP, coins/,
      /former coach/,
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument()
    }
    expect(screen.queryByText(/heart rate/i)).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    expect(desk.accept).not.toHaveBeenCalled()
  })
  it('without the tick nothing is accepted, and it says why', async () => {
    const desk = makeDesk()
    await open(`/invite/${CODE}`, desk)
    await press('Accept')
    expect(screen.getByText(/Tick the box if you agree/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox')).toHaveFocus()
    expect(desk.accept).not.toHaveBeenCalled()
  })
  it('accepts once, however fast you press, and brings the chat', async () => {
    const desk = makeDesk()
    await open(`/invite/${CODE}`, desk)
    agree()
    const button = screen.getByRole('button', { name: 'Accept' })
    await act(async () => {
      fireEvent.click(button)
      fireEvent.click(button)
    })
    expect(desk.accept).toHaveBeenCalledTimes(1)
    expect(desk.accept).toHaveBeenCalledWith(CODE)
    expect(screen.getByText(/is your coach now/)).toHaveTextContent('Cora')
    expect(refresh).toHaveBeenCalledTimes(1)
  })
  it.each([
    ['refused', async () => 'failed' as const],
    ['cut off', () => Promise.reject(new Error('offline'))],
  ])('a %s answer can be tried again', async (_how, accept) => {
    const desk = makeDesk()
    desk.accept.mockImplementationOnce(accept)
    await open(`/invite/${CODE}`, desk)
    agree()
    await press('Accept')
    expect(screen.getByText(/accepting twice does no harm/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox')).toBeChecked()
    await press('Accept')
    expect(screen.getByText(/is your coach now/)).toBeInTheDocument()
  })
  it.each([
    ['own', /your own invitation/],
    ['used', /already used/],
    ['cancelled', /no longer valid/],
    ['expired', /has expired/],
    ['not-found', /don’t know this code/],
    ['too-many', /in an hour/],
    ['no-account', /Finish your account/],
  ] as const)('%s explains and offers no Accept', async (status, text) => {
    await open(`/invite/${CODE}`, makeDesk({ status, coach: null }))
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
  it('a code that was used up in the meantime says so', async () => {
    const desk = makeDesk()
    desk.accept.mockResolvedValue('used')
    await open(`/invite/${CODE}`, desk)
    agree()
    await press('Accept')
    expect(screen.getByText(/already used/)).toBeInTheDocument()
    expect(refresh).not.toHaveBeenCalled()
  })
  it('opening it again after accepting just says who coaches you', async () => {
    await open(`/invite/${CODE}`, makeDesk({ status: 'accepted', coach }))
    expect(screen.getByText(/is your coach now/)).toBeInTheDocument()
  })
  it('an unreachable server is not a bad code', async () => {
    const desk = makeDesk()
    desk.preview.mockRejectedValueOnce(new Error('down'))
    await open(`/invite/${CODE}`, desk)
    expect(screen.getByRole('alert')).toHaveTextContent('still valid')
    await press('Try again')
    expect(screen.getByText(/wants to coach you/)).toBeInTheDocument()
  })
  it('with a coach you must end that one first; the consent is asked again after', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const desk = makeDesk({ status: 'has-coach', coach })
    await open(`/invite/${CODE}`, desk)
    expect(screen.getByText(/only one coach at a time/)).toBeInTheDocument()
    desk.preview.mockResolvedValue({ status: 'ok', coach })
    await press('End coaching')
    expect(desk.end).toHaveBeenCalledWith('k1')
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    expect(desk.accept).not.toHaveBeenCalled()
  })
  it('a coach found only while accepting leads to the same choice, and back', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const desk = makeDesk()
    desk.accept.mockResolvedValueOnce('has-coach')
    await open(`/invite/${CODE}`, desk)
    agree()
    await press('Accept')
    await press('End coaching')
    await press('Accept')
    expect(screen.getByText(/is your coach now/)).toBeInTheDocument()
  })
  it('a consent never carries over to another invitation', async () => {
    const desk = makeDesk()
    await open(`/invite/${CODE}`, desk)
    agree()
    await act(async () => fireEvent.click(screen.getByText('other invitation')))
    expect(desk.preview).toHaveBeenLastCalledWith('OTHERXYZ')
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })
  it('leaving before the answer changes nothing', async () => {
    const desk = makeDesk()
    let late: (s: 'accepted') => void = () => undefined
    desk.accept.mockImplementation(() => new Promise((r) => (late = r)))
    await open(`/invite/${CODE}`, desk)
    agree()
    await press('Accept')
    await act(async () => fireEvent.click(screen.getByRole('link', { name: 'Not now' })))
    await act(async () => late('accepted'))
    expect(screen.getByText('plan page')).toBeInTheDocument()
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('the code on its way', () => {
  it.each([
    ['Log in', '/login'],
    ['Create an account', '/onboarding'],
  ])('logged out: waits through "%s"', async (link, path) => {
    const desk = makeDesk()
    await open('/invite/k7qm-4xpd', null, { status: 'out', account: null })
    expect(screen.getByText(/Nothing is shared until you accept/)).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('main')).getByRole('link', { name: link }))
    expect(where()).toBe(path)
    expect(pendingCode.get()).toBe(CODE)
    expect(desk.preview).not.toHaveBeenCalled()
  })
  it('a login without an account goes to finish it', async () => {
    await open(`/invite/${CODE}`, makeDesk(), { account: null })
    fireEvent.click(screen.getByRole('link', { name: 'Finish your account' }))
    expect(where()).toBe('/onboarding')
    expect(pendingCode.get()).toBe(CODE)
  })
  it('opens the invitation by itself once logged in, and only once', async () => {
    pendingCode.set(CODE)
    const desk = makeDesk()
    const view = await open('/login', null, { status: 'out', account: null })
    expect(where()).toBe('/login')
    view.rerender(ui('/login', null, { account: null })) // login made, account still missing
    await act(async () => undefined)
    expect(where()).toBe('/login')
    view.rerender(ui('/login', desk))
    await act(async () => undefined)
    expect(where()).toBe(`/invite/${CODE}`)
    expect(pendingCode.get()).toBeNull()
    fireEvent.click(screen.getByRole('link', { name: 'Not now' }))
    expect(where()).toBe('/')
  })
  it('the code survives into another tab, like the one the confirmation email opens', () => {
    pendingCode.set(CODE)
    sessionStorage.clear() // a new tab starts with an empty tab storage
    expect(pendingCode.get()).toBe(CODE)
  })
  it('a code waits a day, not forever', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    pendingCode.set(CODE)
    now.mockReturnValue(1_000_000 + 23 * 3600_000)
    expect(pendingCode.get()).toBe(CODE)
    now.mockReturnValue(1_000_000 + 25 * 3600_000)
    expect(pendingCode.get()).toBeNull()
    expect(localStorage.getItem('shortpace:invite')).toBeNull()
  })
  it('anything odd in storage counts as no code', () => {
    localStorage.setItem('shortpace:invite', 'K7QM4XPD') // the old plain form, or junk
    expect(pendingCode.get()).toBeNull()
  })
  it('nothing waiting, nowhere to go', async () => {
    await open('/login', makeDesk())
    expect(where()).toBe('/login')
  })
  it('a build without accounts says so', async () => {
    await open(`/invite/${CODE}`, null, { status: 'unavailable', account: null })
    expect(screen.getByText(/needs accounts/)).toBeInTheDocument()
  })
  it('a blocked tab storage never breaks the page', () => {
    const boom = () => {
      throw new Error('blocked')
    }
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(boom)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(boom)
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(boom)
    pendingCode.set(CODE)
    expect(pendingCode.get()).toBeNull()
    expect(() => pendingCode.clear()).not.toThrow()
  })
  it('reads codes however they are written', () => {
    expect(cleanCode(' k7qm – 4xpd\n')).toBe(CODE)
    expect(showCode(CODE)).toBe('K7QM-4XPD')
    expect(inviteLink(CODE)).toMatch(/#\/invite\/K7QM4XPD$/)
  })
  it('typing a code opens it; a short one explains', async () => {
    await open('/invite', makeDesk())
    const field = screen.getByLabelText('Code from your coach')
    fireEvent.change(field, { target: { value: 'k7qm' } })
    await press('Show invitation')
    expect(screen.getByText(/8 letters and numbers/)).toBeInTheDocument()
    expect(where()).toBe('/invite')
    fireEvent.change(field, { target: { value: 'k7qm-4xpd' } })
    await press('Show invitation')
    expect(where()).toBe(`/invite/${CODE}`)
  })
})

const alone = async (node: React.ReactNode) => {
  const view = render(
    <ChatContext value={{ chats: [], failed: false, version: 0, refresh, desk: null }}>
      <MemoryRouter>{node}</MemoryRouter>
    </ChatContext>,
  )
  await act(async () => undefined)
  return view
}

describe('your coach', () => {
  it('lets you hide from your squad, and puts it back when that fails', async () => {
    const desk = makeDesk()
    await alone(<YourCoach desk={desk} />)
    const box = screen.getByRole('checkbox', { name: /^Show me to my squad/ })
    expect(box).toBeChecked()
    fireEvent.click(box)
    expect(desk.setShownToSquad).toHaveBeenCalledWith(false)
    await waitFor(() => expect(box).not.toBeChecked())
    desk.setShownToSquad.mockResolvedValueOnce(false)
    fireEvent.click(box)
    expect(
      await screen.findByText('We couldn’t change that. Please try again.'),
    ).toBeInTheDocument()
    expect(box).not.toBeChecked()
  })
  it('names the coach and ends it only after a yes', async () => {
    const desk = makeDesk()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await alone(<YourCoach desk={desk} />)
    expect(screen.getByText('Olga')).toBeInTheDocument()
    await press('End coaching')
    expect(confirm.mock.calls[0]?.[0]).toMatch(/lose access.*at once.*You keep your plan/s)
    expect(desk.end).not.toHaveBeenCalled()
    confirm.mockReturnValue(true)
    await press('End coaching')
    expect(desk.end).toHaveBeenCalledWith('k1')
    expect(screen.getByLabelText('Code from your coach')).toBeInTheDocument()
    expect(refresh).toHaveBeenCalledTimes(1)
  })
  it.each([
    ['refused', async () => false],
    ['cut off', () => Promise.reject(new Error('x'))],
  ])('a %s end says the coach still has access', async (_how, end) => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const desk = makeDesk()
    desk.end.mockImplementation(end)
    await alone(<YourCoach desk={desk} />)
    await press('End coaching')
    expect(screen.getByText(/still has access/)).toBeInTheDocument()
    expect(screen.getByText('Olga')).toBeInTheDocument()
  })
  it('without a coach offers the code field', async () => {
    const desk = makeDesk()
    desk.myCoach.mockResolvedValue(null)
    await alone(<YourCoach desk={desk} />)
    expect(screen.getByText(/You have no coach/)).toBeInTheDocument()
  })
  it('never claims "no coach" when it cannot know', async () => {
    const desk = makeDesk()
    desk.myCoach.mockRejectedValueOnce(new Error('down'))
    await alone(<YourCoach desk={desk} />)
    expect(screen.queryByText(/You have no coach/)).not.toBeInTheDocument()
    await press('Try again')
    expect(screen.getByText('Olga')).toBeInTheDocument()
  })
})

describe('inviting', () => {
  const writeText = vi.fn<(t: string) => Promise<void>>()
  beforeEach(() => {
    writeText.mockReset().mockResolvedValue()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  })
  const label = (value: string) =>
    fireEvent.change(screen.getByLabelText(/For whom/), { target: { value } })
  const item = {
    id: 'i1',
    label: 'Petra',
    createdAt: '2026-11-30T10:00:00Z',
    expiresAt: '2026-12-07T10:00:00Z',
    expired: false,
  }

  it('makes one code, shows it now, and copies link or code', async () => {
    const desk = makeDesk()
    await alone(<InviteRunner desk={desk} />)
    label('  Petra ')
    const form = screen.getByLabelText(/For whom/).closest('form') as HTMLFormElement
    await act(async () => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    expect(desk.create).toHaveBeenCalledTimes(1)
    expect(desk.create).toHaveBeenCalledWith('Petra')
    expect(screen.getByText('K7QM-4XPD')).toBeInTheDocument()
    expect(screen.getByText(/Send this to Petra/)).toHaveTextContent('You see it only now.')
    expect(desk.open).toHaveBeenCalledTimes(2)
    await press('Copy link')
    expect(writeText).toHaveBeenLastCalledWith(inviteLink(CODE))
    await press('Copy code')
    expect(writeText).toHaveBeenLastCalledWith('K7QM-4XPD')
    expect(screen.getByText('Code copied.')).toBeInTheDocument()
  })
  it('without a share sheet, offers WhatsApp and email with the code and link', async () => {
    await alone(<InviteRunner desk={makeDesk()} />)
    await press('Create invite')
    const whatsapp = screen.getByRole('link', { name: 'Send on WhatsApp' })
    const sent = decodeURIComponent(whatsapp.getAttribute('href') ?? '')
    expect(sent).toContain('wa.me/?text=')
    expect(sent).toContain('K7QM-4XPD')
    expect(sent).toContain(inviteLink(CODE))
    expect(screen.getByRole('link', { name: 'Send by email' }).getAttribute('href')).toMatch(
      /^mailto:\?subject=/,
    )
    expect(screen.queryByRole('button', { name: 'Share invite' })).not.toBeInTheDocument()
  })
  it('on a phone, one button opens the share sheet; closing it says nothing', async () => {
    const original = window.matchMedia
    const share = vi.fn(async () => {
      throw Object.assign(new Error('closed'), { name: 'AbortError' })
    })
    window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    try {
      await alone(<InviteRunner desk={makeDesk()} />)
      await press('Create invite')
      await press('Share invite')
      expect(share).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'ShortPace', url: inviteLink(CODE) }),
      )
      expect(screen.queryByText(/Sharing didn’t work/)).not.toBeInTheDocument()
    } finally {
      window.matchMedia = original
      Reflect.deleteProperty(navigator, 'share')
    }
  })
  it('a browser that cannot copy says what to do', async () => {
    writeText.mockRejectedValue(new Error('no'))
    await alone(<InviteRunner desk={makeDesk()} />)
    await press('Create invite')
    await press('Copy link')
    expect(screen.getByText(/Select the link and copy it by hand/)).toBeInTheDocument()
  })
  it.each([
    ['too-many', async () => 'too-many' as const, /20 open invitations/],
    ['failed', async () => 'failed' as const, /couldn’t make a code/],
    ['offline', () => Promise.reject(new Error('x')), /couldn’t make a code/],
  ])('%s keeps the note', async (_how, create, text) => {
    const desk = makeDesk()
    desk.create.mockImplementation(create)
    await alone(<InviteRunner desk={desk} />)
    label('Petra')
    await press('Create invite')
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.getByLabelText(/For whom/)).toHaveValue('Petra')
  })
  it('a note has a limit', async () => {
    const desk = makeDesk()
    await alone(<InviteRunner desk={desk} />)
    label('x'.repeat(61))
    await press('Create invite')
    expect(desk.create).not.toHaveBeenCalled()
    label('x'.repeat(60))
    await press('Create invite')
    expect(desk.create).toHaveBeenCalledTimes(1)
  })
  it('lists open ones, cancels, and hides the code it belonged to', async () => {
    const desk = makeDesk()
    desk.open.mockResolvedValue([item, { ...item, id: 'i2', label: '', expired: true }])
    await alone(<InviteRunner desk={desk} />)
    const list = screen.getByRole('list', { name: 'Open invitations' })
    expect(within(list).getByText('No note')).toBeInTheDocument()
    expect(within(list).getByText(/^expired/)).toBeInTheDocument()
    expect(within(list).getAllByRole('button')).toHaveLength(1)
    await press('Create invite')
    desk.open.mockResolvedValue([])
    await press(/Cancel invitation: Petra/)
    expect(desk.cancel).toHaveBeenCalledWith('i1')
    expect(screen.queryByText('K7QM-4XPD')).not.toBeInTheDocument()
    expect(screen.queryByText('Petra')).not.toBeInTheDocument()
  })
  it.each([
    ['refused', async () => false],
    ['cut off', () => Promise.reject(new Error('x'))],
  ])('a %s cancel says the code still works', async (_how, cancel) => {
    const desk = makeDesk()
    desk.open.mockResolvedValue([item])
    desk.cancel.mockImplementation(cancel)
    await alone(<InviteRunner desk={desk} />)
    await press(/Cancel invitation/)
    expect(screen.getByText(/It still works/)).toBeInTheDocument()
  })
  it('says when the list could not be loaded', async () => {
    const desk = makeDesk()
    desk.open.mockRejectedValueOnce(new Error('down'))
    await alone(<InviteRunner desk={desk} />)
    expect(screen.getByRole('alert')).toHaveTextContent('couldn’t load your open invitations')
    await press('Try again')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('the desk', () => {
  function db(rpcReply: object, tables: Record<string, object[]> = {}, tableError = false) {
    const rpc = vi.fn(async () => ({ data: null, error: null, ...rpcReply }))
    const from = (table: string) => {
      let rows = (tables[table] ?? []) as Record<string, unknown>[]
      const q = {
        select: () => q,
        eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
        maybeSingle: async () =>
          tableError
            ? { data: null, error: { message: 'x' } }
            : { data: rows[0] ?? null, error: null },
      }
      return q
    }
    return { rpc, desk: createInviteDesk({ rpc, from } as unknown as SupabaseClient, 'me') }
  }
  const coaching = [
    { id: 'old', coach_id: 'c', trainee_id: 'me', status: 'ended' },
    { id: 'k', coach_id: 'c', trainee_id: 'me', status: 'active' },
    { id: 't', coach_id: 'me', trainee_id: 'r', status: 'active' },
    { id: 'u', coach_id: 'me', trainee_id: 's', status: 'ended' },
  ]
  it('accepts with the current consent wording', async () => {
    const d = db({ data: 'accepted' })
    expect(await d.desk.accept(CODE)).toBe('accepted')
    expect(d.rpc).toHaveBeenCalledWith('accept_invitation', {
      p_code: CODE,
      p_consent: CONSENT_VERSION,
    })
    expect(await db({ error: { code: 'x' } }).desk.accept(CODE)).toBe('failed')
    await expect(db({ data: 'surprise' }).desk.accept(CODE)).rejects.toThrow()
  })
  it('reads a preview, with or without a name', async () => {
    const row = { status: 'ok', coach_nickname: 'N', coach_real_name: 'R' }
    expect(await db({ data: [row] }).desk.preview(CODE)).toEqual({
      status: 'ok',
      coach: { nickname: 'N', realName: 'R' },
    })
    expect(
      (await db({ data: [{ status: 'used', coach_nickname: null }] }).desk.preview(CODE)).coach,
    ).toBeNull()
    await expect(db({ error: { message: 'x' } }).desk.preview(CODE)).rejects.toThrow()
    await expect(db({ data: [{ status: 'new thing' }] }).desk.preview(CODE)).rejects.toThrow()
  })
  it('finds the active coach, never an ended one or your own trainees', async () => {
    const account = [{ id: 'c', nickname: 'N', real_name: 'R' }]
    expect(await db({}, { coaching, account }).desk.myCoach()).toEqual({
      coachingId: 'k',
      nickname: 'N',
      realName: 'R',
      shownToSquad: false,
    })
    expect(await db({}, { coaching: coaching.slice(2) }).desk.myCoach()).toBeNull()
    await expect(db({}, {}, true).desk.myCoach()).rejects.toThrow()
  })
  it('finds the coaching with one trainee', async () => {
    const { desk } = db({}, { coaching })
    expect(await desk.coachingWith('r')).toBe('t')
    expect(await desk.coachingWith('s')).toBeNull()
  })
  it('ending twice is fine; a failure is only a success if it is really over', async () => {
    const ended = (tables: object[], fail = false) =>
      db({ error: { code: '42501' } }, { coaching: tables }, fail).desk.end('k')
    expect(await db({}).desk.end('k')).toBe(true)
    expect(await ended([{ id: 'k', status: 'ended' }])).toBe(true)
    expect(await ended([{ id: 'k', status: 'active' }])).toBe(false)
    expect(await ended([], true)).toBe(false)
  })
  it('creates, lists and cancels', async () => {
    expect(await db({ data: [{ code: 'C', expires_at: 'E' }] }).desk.create('x')).toEqual({
      code: 'C',
      expiresAt: 'E',
    })
    expect(await db({ error: { code: '54000' } }).desk.create('x')).toBe('too-many')
    expect(await db({ error: { code: '42501' } }).desk.create('x')).toBe('failed')
    const row = { id: 'i', label: 'L', created_at: 'a', expires_at: 'e', expired: true }
    expect(await db({ data: [row] }).desk.open()).toEqual([
      { id: 'i', label: 'L', createdAt: 'a', expiresAt: 'e', expired: true },
    ])
    await expect(db({ error: { message: 'x' } }).desk.open()).rejects.toThrow()
    expect(await db({}).desk.cancel('i')).toBe(true)
    expect(await db({ error: {} }).desk.cancel('i')).toBe(false)
  })
})
