import { Button } from '../../ui/Button'

export function CoachLoading() {
  return <p role="status">Loading…</p>
}
export function CoachError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <p role="alert">We can’t reach the server. Nothing is lost.</p>
      <div>
        <Button onClick={onRetry}>Try again</Button>
      </div>
    </div>
  )
}
