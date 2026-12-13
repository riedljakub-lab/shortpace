import { render, screen } from '@testing-library/react'
import { lazy, Suspense, type ComponentType } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PageBoundary } from './PageBoundary'

const Gone = lazy(() => Promise.reject<{ default: ComponentType }>(new Error('old file')))

describe('a page that can’t be fetched', () => {
  it('says so, offers a reload, and lets you carry on elsewhere', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined) // React reports it too
    const at = (path: string) => (
      <PageBoundary path={path}>
        <Suspense fallback="Loading…">{path === '/shop' ? <Gone /> : <p>Log page</p>}</Suspense>
      </PageBoundary>
    )
    const { rerender } = render(at('/shop'))
    expect(await screen.findByRole('alert')).toHaveTextContent('This page didn’t open')
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    rerender(at('/log'))
    expect(await screen.findByText('Log page')).toBeInTheDocument()
    vi.restoreAllMocks()
  })
})
