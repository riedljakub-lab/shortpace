import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RunnerAvatar } from './RunnerAvatar'

describe('RunnerAvatar', () => {
  it('says who it is and the level, clamped to 1–10', () => {
    render(<RunnerAvatar runner="early-bird" level={14} />)
    expect(screen.getByRole('img', { name: '5 a.m. runner, level 10' })).toBeInTheDocument()
  })
  it('is silent when decorative, and keeps whole pixels', () => {
    const { container } = render(
      <RunnerAvatar runner="marathon" level={3} crop="square" size={48} decorative />,
    )
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('viewBox', '4 0 24 24')
    expect(svg).toHaveAttribute('width', '48')
    expect(screen.queryByRole('img')).toBeNull()
  })
})
