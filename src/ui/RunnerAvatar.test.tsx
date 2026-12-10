import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RunnerAvatar } from './RunnerAvatar'

describe('RunnerAvatar', () => {
  it('says who it is and the level, clamped to 1–10', () => {
    render(<RunnerAvatar runner="early-bird" level={14} />)
    expect(screen.getByRole('img', { name: '5 a.m. runner, level 10' })).toBeInTheDocument()
  })
  it('fits the whole runner in a square tile, with the scene stretched to the edges', () => {
    const { container } = render(
      <RunnerAvatar runner="old-shirt" sex="women" level={1} crop="tile" decorative />,
    )
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('viewBox', '-10 -4 52 52')
    expect(svg).toHaveAttribute('height', '104')
    expect(container.querySelector('rect[x="-10"][y="-4"]')).not.toBeNull()
  })
  it("names the women's or men's variant", () => {
    render(<RunnerAvatar runner="gym-bro" sex="women" level={2} />)
    expect(screen.getByRole('img', { name: 'Gym girlie, level 2' })).toBeInTheDocument()
  })
  it('is silent when decorative, and keeps whole pixels', () => {
    const { container } = render(
      <RunnerAvatar runner="marathon" level={3} crop="square" size={44} decorative />,
    )
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('viewBox', '5 -3 22 22')
    expect(svg).toHaveAttribute('width', '44')
    expect(screen.queryByRole('img')).toBeNull()
  })
})
