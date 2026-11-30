import { Link } from 'react-router'
import { useAuth } from '../../auth/authContext'

/** Empty until V8 brings the chat. */
export function MessagesPage() {
  const { status } = useAuth()
  return (
    <section className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Messages</h1>
      <div className="flex flex-col gap-2 rounded-xl bg-surface p-6">
        <p className="text-lg font-semibold">No messages yet</p>
        <p className="text-muted">
          {status === 'out' ? (
            <>
              Messages need an account.{' '}
              <Link to="/login" className="font-semibold text-accent underline">
                Log in
              </Link>{' '}
              to see yours.
            </>
          ) : (
            'This is where you and your coach will write to each other. Chat is coming soon.'
          )}
        </p>
      </div>
    </section>
  )
}
