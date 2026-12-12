import { act, fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter, useNavigate } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useOpenAtTop } from './useOpenAtTop'

function Shell() {
  useOpenAtTop()
  const navigate = useNavigate()
  return (
    <>
      <Link to="/log">Log</Link>
      <Link to="/log?range=1y">Range</Link>
      <button onClick={() => void navigate(-1)}>Back</button>
    </>
  )
}

describe('opening a page', () => {
  afterEach(() => vi.restoreAllMocks())
  it('starts at the top, but not on a reload, a change in the address, or Back', async () => {
    const top = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    const tap = (name: string) => act(async () => void fireEvent.click(screen.getByText(name)))
    render(
      <MemoryRouter initialEntries={['/plan']}>
        <Shell />
      </MemoryRouter>,
    )
    expect(top).not.toHaveBeenCalled()
    await tap('Log')
    expect(top).toHaveBeenCalledExactlyOnceWith(0, 0)
    await tap('Range')
    await tap('Back')
    await tap('Back') // the plan again
    expect(top).toHaveBeenCalledTimes(1)
  })
})
