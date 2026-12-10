import { useContext, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { AuthContext } from '../../auth/authContext'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/form'
import { Notice } from '../../ui/Notice'

/** The one way to erase everything. Asks for the nickname so it can't happen by a stray click. */
export function DeleteAccount() {
  // Optional: Settings also works without login (browser mode, and in tests).
  const auth = useContext(AuthContext)
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!auth || auth.status !== 'in') return null
  const nickname = auth.account?.nickname ?? ''
  // A login without a finished account has no nickname to type; it can go with one click.
  const matches = typed.trim().toLowerCase() === nickname.toLowerCase()

  async function handleDelete(event: FormEvent) {
    event.preventDefault()
    if (!auth || !matches || busy) return
    setBusy(true)
    const problem = await auth.deleteAccount(typed)
    setBusy(false)
    if (problem) {
      setError(problem)
      return
    }
    void navigate('/login', { replace: true, state: { deleted: true } })
  }

  return (
    <section
      aria-labelledby="delete-account-heading"
      className="flex flex-col gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6"
    >
      <h2 id="delete-account-heading" className="text-xl font-bold tracking-tight">
        Delete my account
      </h2>
      <p className="text-muted">
        Erases your account and login, with your profile, runs, plan, XP, coins, badges and chats.
      </p>
      {open ? (
        <form onSubmit={(e) => void handleDelete(e)} className="flex flex-col gap-4">
          <Notice tone="warning">
            <ul className="flex list-disc flex-col gap-1 pl-5">
              <li>This can’t be undone.</li>
              <li>Chats disappear for the other person too.</li>
              <li>Any coaching you have ends.</li>
              <li>Voice recordings are removed within about a day.</li>
              <li>Backups of our database age out on their own, within a few weeks.</li>
              <li>Want to keep a copy? Use “Download all my data” first.</li>
            </ul>
          </Notice>
          <TextField
            id="delete-nickname"
            label={`Type your nickname, ${nickname}, to confirm`}
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <div role="alert">{error ? <Notice tone="warning">{error}</Notice> : null}</div>
          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              variant="secondary"
              className="border-danger text-danger"
              disabled={!matches || busy}
            >
              {busy ? 'Deleting…' : 'Delete my account for good'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setOpen(false)
                setTyped('')
                setError(null)
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div>
          <Button
            variant="secondary"
            className="border-danger text-danger"
            onClick={() => setOpen(true)}
          >
            Delete my account
          </Button>
        </div>
      )}
    </section>
  )
}
