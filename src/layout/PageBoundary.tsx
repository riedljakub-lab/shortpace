import { Component, type ReactNode } from 'react'
import { Button } from '../ui/Button'

/**
 * A page that can't be shown says so instead of leaving a blank screen. Pages are fetched when
 * first opened, which fails when you're offline or the app was updated while it was open.
 */
export class PageBoundary extends Component<
  { children: ReactNode; path: string },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidUpdate(before: { path: string }, was: { failed: boolean }) {
    // Somewhere else: give that page its chance.
    if (was.failed && before.path !== this.props.path) this.setState({ failed: false })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p>
          This page didn’t open. Check that you’re online, then reload. ShortPace may have been
          updated.
        </p>
        <Button onClick={() => window.location.reload()}>Reload</Button>
      </div>
    )
  }
}
