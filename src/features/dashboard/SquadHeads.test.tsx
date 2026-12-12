import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_LOOK } from '../../config/look'
import { SquadHeads } from './SquadHeads'
import { UpcomingRaces } from './UpcomingRaces'

const head = (nickname: string, coach = false) => ({ nickname, look: DEFAULT_LOOK, coach })

/** Pretend every box on the page is this big: jsdom has no layout of its own. */
const room = (width: number, height: number) => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height)
}
afterEach(() => vi.restoreAllMocks())

describe('the squad heads', () => {
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ ...head(`R${i}`), to: `/coach/runner/${i}` }))
  const show = (n: number) =>
    render(
      <MemoryRouter>
        <SquadHeads squad={many(n)} title="Squad" moreTo="/coach/plan" />
      </MemoryRouter>,
    )
  it('shows what fits and counts the rest in the last place', () => {
    room(400, 140) // 5 across, 2 down
    const { unmount } = show(10)
    expect(screen.getAllByRole('link')).toHaveLength(10)
    expect(screen.queryByText(/others$/)).not.toBeInTheDocument()
    unmount()
    show(11)
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(10)
    expect(links[0]).toHaveAttribute('href', '/coach/runner/0')
    expect(links.at(-1)).toHaveTextContent('+2 others')
    expect(links.at(-1)?.querySelectorAll('svg')).toHaveLength(2)
    expect(links.at(-1)).toHaveAttribute('href', '/coach/plan')
  })
  it('never counts higher than 99+', () => {
    room(400, 64)
    show(200)
    expect(screen.getAllByRole('link').at(-1)).toHaveTextContent('99+ others')
    expect(screen.getAllByRole('link').at(-1)?.querySelectorAll('svg')).toHaveLength(3)
  })
  it('shows the coach first and marked, then the teammates', () => {
    render(<SquadHeads squad={[head('Cora', true), head('Eva'), head('Petr')]} />)
    const squad = screen.getByRole('region', { name: /^Your squad/ })
    expect(squad).toHaveTextContent('coached by Cora')
    expect(
      within(squad)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Cora (coach)', 'Eva', 'Petr'])
  })
  it('says where the teammates are when none show themselves yet', () => {
    render(<SquadHeads squad={[head('Cora', true)]} />)
    expect(screen.getByText(/Teammates show up here/)).toBeInTheDocument()
  })
})

describe('the upcoming races', () => {
  const race = (i: number) => ({ date: `2027-03-${10 + i}`, name: `Race ${i}`, km: 21.1, min: 105 })
  it('shows date, name, km and time, and leaves out what is not set', () => {
    render(<UpcomingRaces races={[race(0), { date: '2027-04-01', name: 'Fun run' }]} />)
    const [first, second] = screen.getAllByRole('listitem')
    expect(first).toHaveTextContent('Wed 10 MarRace 0Distance 21.1 kmTime 1:45:00')
    expect(second).toHaveTextContent(/^Thu 1 AprFun run$/)
  })
  it('shows as many as fit and says how many there are', () => {
    room(400, 90)
    render(<UpcomingRaces races={Array.from({ length: 15 }, (_, i) => race(i))} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByRole('heading')).toHaveTextContent('Next races · 3 of 15')
  })
})
