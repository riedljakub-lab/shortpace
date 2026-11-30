export function CoachMessagesPage() {
  return (
    <section className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Messages</h1>
      <div className="rounded-xl bg-surface p-6">
        <p className="text-lg font-semibold">No messages yet</p>
        <p className="text-muted">Chat with your trainees is coming soon.</p>
      </div>
    </section>
  )
}

export function CoachDashboardPage() {
  return (
    <section className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Dashboard</h1>
      <div className="rounded-xl bg-surface p-6">
        <p className="text-lg font-semibold">
          <span aria-hidden="true">🔒 </span>Locked for now
        </p>
        <p className="text-muted">Your coach dashboard comes in a later version.</p>
      </div>
    </section>
  )
}
