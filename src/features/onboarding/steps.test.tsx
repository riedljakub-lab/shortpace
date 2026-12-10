import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RUNNERS } from '../../config/runners'
import { INITIAL_DRAFT } from './draft'
import { ConfirmStep } from './steps/ConfirmStep'
import { DataStep } from './steps/DataStep'
import { GoalStep } from './steps/GoalStep'
import { RunnerStep } from './steps/RunnerStep'

const props = { draft: INITIAL_DRAFT, update: () => undefined, errors: {} }

describe('the phone-friendly steps', () => {
  it('your runner: every free runner is in the row', () => {
    // Runners show once the race category is chosen: it decides which variant.
    render(<RunnerStep {...props} draft={{ ...INITIAL_DRAFT, sex: 'women' }} />)
    const row = screen.getByRole('group', { name: 'Your runner' })
    const free = RUNNERS.filter((r) => r.price === 0)
    expect(within(row).getAllByRole('radio')).toHaveLength(free.length)
  })

  it('your goal: only the distance and the pace', () => {
    render(<GoalStep {...props} />)
    expect(screen.queryByLabelText(/Real name/)).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('almost there: optional name, coach, and one box', () => {
    render(<ConfirmStep {...props} />)
    expect(screen.getByLabelText('Real name (optional)')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /I am also a coach/ })).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
  })

  it('your running: a link straight to the Garmin activities', () => {
    render(<DataStep {...props} draft={{ ...INITIAL_DRAFT, hasData: true }} />)
    expect(
      screen.getByRole('link', { name: 'Open your activities on the Garmin website' }),
    ).toHaveAttribute('href', 'https://connect.garmin.com/modern/activities')
  })
})
