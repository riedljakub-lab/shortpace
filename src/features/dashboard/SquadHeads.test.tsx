import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DEFAULT_LOOK } from '../../config/look'
import { SquadHeads } from './SquadHeads'

const head = (nickname: string, coach = false) => ({ nickname, look: DEFAULT_LOOK, coach })

describe('the squad heads', () => {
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
