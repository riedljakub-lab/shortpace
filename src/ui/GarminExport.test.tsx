import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GarminExport } from './GarminExport'

const original = window.matchMedia
afterEach(() => {
  window.matchMedia = original
  vi.unstubAllGlobals()
})

function phone(writeText: (text: string) => Promise<void>) {
  window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia
  vi.stubGlobal('navigator', { clipboard: { writeText } })
}
const press = () =>
  act(async () => fireEvent.click(screen.getByRole('button', { name: 'Copy Garmin address' })))

describe('getting to Garmin’s website', () => {
  it('is a plain link on a laptop', () => {
    render(<GarminExport />)
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      'https://connect.garmin.com/modern/activities',
    )
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('is a copied address on a phone: no link the app could take over', async () => {
    const writeText = vi.fn(async () => {})
    phone(writeText)
    render(<GarminExport />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    await press()
    expect(writeText).toHaveBeenCalledWith('https://connect.garmin.com/modern/activities')
    expect(screen.getByRole('status')).toHaveTextContent('Copied.')
  })

  it('says what to do when copying is blocked', async () => {
    phone(async () => {
      throw new Error('blocked')
    })
    render(<GarminExport />)
    await press()
    expect(screen.getByRole('status')).toHaveTextContent('Press and hold the address')
  })
})
