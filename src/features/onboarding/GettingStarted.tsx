import { useContext, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { AuthContext } from '../../auth/authContext'
import { ONBOARDING } from '../../config/economy'
import { useData } from '../../data/dataContext'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { CheckIcon } from '../../ui/icons'
import { useWallet } from '../../wallet/walletContext'

const HIDDEN_KEY = 'shortpace.getting-started.hidden'

function wasHidden() {
  try {
    return localStorage.getItem(HIDDEN_KEY) === 'yes'
  } catch {
    return false
  }
}

/** What is left to set up, and the coins for it. Only in an account; gone once all is done. */
export function GettingStarted({ hideable = false }: { hideable?: boolean }) {
  const { source } = useData()
  const { events, refresh } = useWallet()
  const [hidden, setHidden] = useState(() => hideable && wasHidden())
  const isCoach = useContext(AuthContext)?.account?.isCoach === true
  // Coaches aren't asked to find a coach.
  const steps = ONBOARDING.filter((s) => !(isCoach && s.id === 'coach'))
  const paid = new Set(events?.filter((e) => e.kind === 'onboarding').map((e) => e.label))
  const left = steps.filter((s) => !paid.has(`onboarding:${s.id}`))
  const shown = source.kind === 'account' && events !== null && left.length > 0 && !hidden

  // A step may have been done on another screen (a coach joined): ask to be paid for it.
  useEffect(() => {
    if (shown) void refresh()
  }, [shown, refresh])

  if (!shown) return null

  function hide() {
    try {
      localStorage.setItem(HIDDEN_KEY, 'yes')
    } catch {
      // Private mode: hidden until the next visit.
    }
    setHidden(true)
  }

  return (
    <Card
      title="Getting started"
      subtitle={`${left.reduce((sum, s) => sum + s.coins, 0)} coins still to earn`}
      action={
        hideable ? (
          <Button variant="secondary" onClick={hide}>
            Hide
          </Button>
        ) : undefined
      }
    >
      <ul className="flex flex-col divide-y divide-hairline">
        {steps.map((step) => {
          const done = paid.has(`onboarding:${step.id}`)
          return (
            <li key={step.id} className="flex min-h-12 items-center gap-3 py-2">
              <span
                aria-hidden="true"
                className={`flex size-6 shrink-0 items-center justify-center rounded-full ${done ? 'bg-accent-soft text-accent' : 'border-2 border-line'}`}
              >
                {done ? <CheckIcon className="size-4" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className={done ? 'text-muted' : 'font-semibold'}>{step.title}</span>
                {done ? <span className="sr-only"> (done)</span> : null}
                {!done && 'to' in step ? (
                  <Link
                    to={step.to}
                    className="block font-semibold text-accent underline-offset-4 hover:underline"
                  >
                    {step.action}
                  </Link>
                ) : null}
              </span>
              <span className="shrink-0 text-sm text-muted tabular-nums">
                {done ? '' : '+'}
                {step.coins} coins
              </span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
