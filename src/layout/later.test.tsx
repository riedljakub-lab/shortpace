import { render, screen } from '@testing-library/react'
import { Suspense } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { later } from './later'

const load = () => Promise.resolve({ Shop: () => <p>The shop</p> })
const show = (Page: ReturnType<typeof later>) =>
  render(
    <Suspense fallback="Loading…">
      <Page />
    </Suspense>,
  )

describe('a page fetched later', () => {
  it('is fetched only when opened', async () => {
    const asked = vi.fn(load)
    const Page = later(asked, 'Shop')
    expect(asked).not.toHaveBeenCalled()
    show(Page)
    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expect(await screen.findByText('The shop')).toBeInTheDocument()
  })

  it('shows at once when its code is already here', async () => {
    const Page = later(load, 'Shop')
    await Page.fetch()
    show(Page)
    expect(screen.getByText('The shop')).toBeInTheDocument()
  })
})
