import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { PaceField } from './PaceField'

function Pace({ start = '' }: { start?: string }) {
  const [value, setValue] = useState(start)
  return (
    <>
      <PaceField id="pace" label="Goal pace" value={value} onChange={setValue} />
      <output>{value}</output>
    </>
  )
}

const input = () => screen.getByRole('textbox', { name: 'Goal pace' })
const wheel = (name: string) => screen.getByRole('listbox', { name })

describe('the pace wheel', () => {
  it('opens on a tap instead of the phone keyboard', () => {
    render(<Pace />)
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(input()).toHaveAttribute('inputmode', 'none')
    fireEvent.click(input())
    expect(wheel('Minutes')).toBeInTheDocument()
    expect(wheel('Seconds')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/^$/) // nothing chosen yet
  })

  it('Done keeps what the drums show, even untouched', () => {
    render(<Pace />)
    fireEvent.click(input())
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.getByRole('status')).toHaveTextContent('5:30')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(input()).toHaveFocus()
  })

  it('taps, arrow keys and Home set the pace', () => {
    render(<Pace start="5:30" />)
    fireEvent.click(input())
    fireEvent.click(within(wheel('Minutes')).getByRole('option', { name: '4' }))
    expect(screen.getByRole('status')).toHaveTextContent('4:30')
    fireEvent.keyDown(wheel('Seconds'), { key: 'ArrowDown' })
    expect(screen.getByRole('status')).toHaveTextContent('4:31')
    fireEvent.keyDown(wheel('Minutes'), { key: 'Home' })
    expect(screen.getByRole('status')).toHaveTextContent('2:31')
    fireEvent.keyDown(wheel('Seconds'), { key: 'Escape' })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('a drag lands on the row in the middle', () => {
    render(<Pace start="5:30" />)
    fireEvent.click(input())
    const minutes = wheel('Minutes')
    Object.defineProperty(minutes, 'scrollTop', { value: 44 * 5, configurable: true })
    fireEvent.scroll(minutes)
    expect(screen.getByRole('status')).toHaveTextContent('7:30') // 2 + 5 rows
  })

  it('typing with a keyboard still works', () => {
    render(<Pace />)
    fireEvent.change(input(), { target: { value: '5:15' } })
    expect(screen.getByRole('status')).toHaveTextContent('5:15')
  })
})
