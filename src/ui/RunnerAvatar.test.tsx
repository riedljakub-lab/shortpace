import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RunnerAvatar } from './RunnerAvatar'

const drawing = (container: HTMLElement) =>
  decodeURIComponent(container.querySelector('img')?.getAttribute('src') ?? '')

describe('RunnerAvatar', () => {
  it('says who it is and the level, clamped to 1–10', () => {
    render(<RunnerAvatar runner="early-bird" level={14} />)
    expect(screen.getByRole('img', { name: '5 a.m. runner, level 10' })).toBeInTheDocument()
  })
  it('fits the whole runner in a square tile, with the scene stretched to the edges', () => {
    const { container } = render(
      <RunnerAvatar runner="old-shirt" sex="women" level={1} crop="tile" decorative />,
    )
    expect(container.querySelector('img')).toHaveAttribute('height', '104')
    expect(drawing(container)).toContain('viewBox="-10 -4 52 52"')
    expect(drawing(container)).toContain('M-10 -4h52v1h-52z')
  })
  it("names the women's or men's variant", () => {
    render(<RunnerAvatar runner="gym-bro" sex="women" level={2} />)
    expect(screen.getByRole('img', { name: 'Gym girlie, level 2' })).toBeInTheDocument()
  })
  it('is silent when decorative, and keeps whole pixels', () => {
    const { container } = render(
      <RunnerAvatar runner="marathon" level={3} crop="square" size={44} decorative />,
    )
    expect(drawing(container)).toContain('viewBox="5 -3 22 22"')
    expect(container.querySelector('img')).toHaveAttribute('width', '44')
    expect(screen.queryByRole('img')).toBeNull()
  })
  it('is one element on the page, however many pixels it has', () => {
    const { container } = render(<RunnerAvatar runner="marathon" level={3} />)
    expect(container.querySelectorAll('*')).toHaveLength(1)
  })
  it('never mixes up two runners, levels or variants', () => {
    const { container } = render(
      <>
        <RunnerAvatar runner="marathon" level={3} />
        <RunnerAvatar runner="marathon" level={4} />
        <RunnerAvatar runner="marathon" sex="women" level={3} />
        <RunnerAvatar runner="marathon" level={3} crop="tile" />
        <RunnerAvatar runner="gym-bro" level={3} />
      </>,
    )
    const pictures = [...container.querySelectorAll('img')].map((i) => i.getAttribute('src'))
    expect(new Set(pictures).size).toBe(5)
  })
})
