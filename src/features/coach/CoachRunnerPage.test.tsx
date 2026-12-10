import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ChatContext, type ChatContextValue } from '../../chat/chatContext'
import type { CoachDesk, TraineePlan } from '../../data/coachDesk'
import { DataContext } from '../../data/dataContext'
import type { DataSource } from '../../data/dataSource'
import { addDays } from '../../domain/dates'
import { SAMPLE_PROFILE, sampleRun } from '../../test/fixtures'
import CoachRunnerPage from './CoachRunnerPage'
import { FAMILY_LINES } from '../../config/familyVoice'

const runs = Array.from({ length: 6 }, (_, i) =>
  sampleRun({ id: `r${i}`, date: addDays('2026-11-20', i * 2), distanceKm: 8, durationSec: 2700 }),
)
const anna: TraineePlan = {
  trainee: { id: 'Anna', nickname: 'Anna', realName: 'Anna Real', look: { runner: 'street' } },
  profile: SAMPLE_PROFILE,
  runs,
  weeks: [],
}

async function open(
  plan: (id: string) => Promise<TraineePlan | null>,
  path = '/coach/runner/Anna',
) {
  const desk = { plan: vi.fn(plan) } as unknown as CoachDesk
  const source = { coach: desk } as unknown as DataSource
  const chat = {
    chats: [{ id: 'c1', iAmCoach: true, active: true, otherId: 'Anna' }],
  } as unknown as ChatContextValue
  render(
    <DataContext value={{ source, reload: () => undefined }}>
      <ChatContext value={chat}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="coach/runner/:traineeId" element={<CoachRunnerPage />} />
          </Routes>
        </MemoryRouter>
      </ChatContext>
    </DataContext>,
  )
  await act(async () => undefined)
  return desk
}

describe('a coach opening one runner', () => {
  it('shows that runner’s dashboard, with their plan and chat one tap away', async () => {
    const desk = await open(async () => anna)
    expect(desk.plan).toHaveBeenCalledWith('Anna')
    expect(screen.getByRole('heading', { level: 1, name: 'Anna' })).toBeInTheDocument()
    expect(screen.getByText(/^Gap to goal pace · /)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Their plan' })).toHaveAttribute(
      'href',
      '/coach/plan/Anna',
    )
    expect(screen.getByRole('link', { name: 'Message' })).toHaveAttribute(
      'href',
      '/coach/messages/c1',
    )
  })

  it('never shows level, shorts, XP or coins: those are not shared with a coach', async () => {
    await open(async () => anna)
    expect(screen.queryByText(/^Level/)).not.toBeInTheDocument()
    expect(screen.queryByText(/XP|coins|inseam/i)).not.toBeInTheDocument()
    expect(screen.getByText('Runs', { selector: 'dt' })).toBeInTheDocument()
  })

  it('follows the same time range as the runner’s own dashboard', async () => {
    await open(async () => anna, '/coach/runner/Anna?range=all')
    const group = screen.getByRole('group', { name: 'Time range' })
    expect(within(group).getByRole('radio', { name: 'All time' })).toBeChecked()
    expect(screen.getByText('Runs', { selector: 'dt' }).nextSibling).toHaveTextContent('6')
    fireEvent.click(within(group).getByRole('radio', { name: '1 year' }))
    expect(within(group).getByRole('radio', { name: '1 year' })).toBeChecked()
  })

  it('keeps the empty range neutral: family lines are for the runner only', async () => {
    const old = runs.map((r) => ({ ...r, date: r.date.replace('2026', '2024') }))
    await open(async () => ({ ...anna, runs: old }), '/coach/runner/Anna?range=1m')
    expect(screen.getByRole('heading', { name: 'No runs in this range' })).toBeInTheDocument()
    expect(screen.getByText('Pick a longer range to see older runs.')).toBeInTheDocument()
    const all = Object.values(FAMILY_LINES).flatMap((f) => f.emptyRange)
    for (const line of all)
      expect(screen.queryByText(line, { exact: false })).not.toBeInTheDocument()
  })

  it('says so when this is not (or no longer) your trainee', async () => {
    await open(async () => null)
    expect(screen.getByRole('heading', { level: 1, name: 'Not your trainee' })).toBeInTheDocument()
  })
})
