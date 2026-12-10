import { useRef, useState } from 'react'
import { Navigate } from 'react-router'
import { RUNNERS, runnerLook, type RunnerId } from '../../config/runners'
import { DISTANCE_CLASSES, distanceClass, type DistanceClassId } from '../../config/distances'
import { CLASS_SWITCH_COST } from '../../config/economy'
import { SAFETY_LINE } from '../../config/safety'
import { classLockStatus } from '../../domain/classLock'
import { todayIso } from '../../domain/dates'
import { progression } from '../../domain/levels'
import { needsMarathonWarning } from '../../domain/novice'
import {
  buyRunner,
  canBuyRunner,
  canSwitchClass,
  coinBalance,
  ownsRunner,
  recordClassSwitch,
} from '../../domain/wallet'
import { useData } from '../../data/dataContext'
import { afterSave } from '../../data/dataSource'
import { useProfile } from '../../profile/profileContext'
import { useRuns } from '../../runs/runsContext'
import { RunnerAvatar } from '../../ui/RunnerAvatar'
import { Button } from '../../ui/Button'
import { SelectField } from '../../ui/form'
import { Notice } from '../../ui/Notice'
import { useWallet } from '../../wallet/walletContext'
import { newRunId as newId } from '../log/runDraft'

export function ShopPage() {
  const { profile, saveProfile, switchDistance, changeRunner } = useProfile()
  const { source } = useData()
  const bank = source.bank
  const { runs } = useRuns()
  const { wallet, saveWallet, events, refresh } = useWallet()
  const [message, setMessage] = useState<{ tone: 'info' | 'warning'; text: string } | null>(null)
  const asking = useRef(false)
  const [busy, setBusy] = useState(false)
  const [target, setTarget] = useState<DistanceClassId | ''>('')

  if (!profile) return <Navigate to="/onboarding" replace />

  const today = todayIso()
  const progress = progression(profile, runs, today, events)
  const balance = coinBalance(progress.coins, wallet)
  const lock = classLockStatus(profile.classChosenOn, today)
  // The lock message, whatever distance you'd pick (and however many coins you have).
  const lockCheck = canSwitchClass(profile, '5k', today, Number.POSITIVE_INFINITY)
  const marathonWarning =
    target === 'marathon' && needsMarathonWarning({ ...profile, distanceClass: 'marathon' })

  /** Account: the server does it (or refuses), then we show what the ledger says. */
  function ask(request: () => Promise<boolean>, done: string, failed: string) {
    if (asking.current) return // a ref, because a fast double press comes before the re-render
    asking.current = true
    setBusy(true)
    void request()
      .catch(() => false)
      .then(async (ok) => {
        await refresh()
        setMessage(ok ? { tone: 'info', text: done } : { tone: 'warning', text: failed })
        asking.current = false
        setBusy(false)
      })
  }

  function buy(id: RunnerId) {
    if (busy || !profile) return
    const check = canBuyRunner(wallet, id, balance)
    if (!check.ok) {
      setMessage({ tone: 'warning', text: check.message })
      return
    }
    const done = `${runnerLook(id, profile?.sex).name} unlocked. You’re running as them now.`
    if (bank) {
      ask(
        () => changeRunner(id, true),
        done,
        'The purchase didn’t go through. Check your coins and try again.',
      )
      return
    }
    // Pay, then put it on: a failed save leaves you with the runner, never with lost coins.
    saveWallet(buyRunner(wallet, id, today, newId()))
    saveProfile({ ...profile, look: { runner: id } })
    setMessage({ tone: 'info', text: done })
  }

  function wear(id: RunnerId) {
    if (busy || !profile) return
    const done = `You’re running as the ${runnerLook(id, profile?.sex).name} now.`
    if (bank) {
      ask(() => changeRunner(id, false), done, 'We couldn’t change your runner. Please try again.')
      return
    }
    afterSave(saveProfile({ ...profile, look: { runner: id } }), (saved) =>
      setMessage(
        saved
          ? { tone: 'info', text: done }
          : { tone: 'warning', text: 'We couldn’t change your runner. Please try again.' },
      ),
    )
  }

  function switchClass() {
    if (!target || !profile || busy) return
    const check = canSwitchClass(profile, target, today, balance)
    if (!check.ok) {
      setMessage({ tone: 'warning', text: check.message })
      return
    }
    const from = distanceClass(profile.distanceClass).label
    const to = distanceClass(target).label
    const ok = window.confirm(
      `Switch from the ${from} to the ${to} for ${CLASS_SWITCH_COST} coins? ${bank ? 'This week’s plan stays; the new one starts on Monday.' : 'Your plan updates straight away.'}`,
    )
    if (!ok) return
    if (bank) {
      ask(
        () =>
          switchDistance(target).then((done) => {
            if (done) setTarget('')
            return done
          }),
        `Switched to the ${to}. Your new plan starts on Monday.`,
        'The switch didn’t go through. Check your coins and try again.',
      )
      return
    }
    setBusy(true)
    afterSave(saveProfile({ ...profile, distanceClass: target }), (saved) => {
      setBusy(false)
      if (!saved) {
        setMessage({ tone: 'warning', text: 'We couldn’t switch. No coins were spent.' })
        return
      }
      // Pay only once the switch is really saved.
      saveWallet(recordClassSwitch(wallet, profile.distanceClass, target, today, newId()))
      setTarget('')
      setMessage({ tone: 'info', text: `Switched to the ${to}. Your plan has been updated.` })
    })
  }

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Shop</h1>
        <p className="text-lg">
          You have <strong className="tabular-nums">{balance} coins</strong>.
        </p>
        <p className="text-muted">
          Earn coins by running, resting on rest days and completing weeks. No real money, ever.
        </p>
      </div>

      <div role="status">
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      </div>

      <section
        aria-labelledby="runners-heading"
        className="flex flex-col gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6"
      >
        <div>
          <h2 id="runners-heading" className="text-xl font-bold tracking-tight">
            Runners
          </h2>
          <p className="text-muted">
            Pick who you run as. The length of the shorts is earned on the road.
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {RUNNERS.map((r) => {
            const owned = ownsRunner(wallet, r.id)
            const wearing = profile.look.runner === r.id
            const short = !owned && balance < r.price
            const { name, tagline } = runnerLook(r.id, profile.sex)
            return (
              <li
                key={r.id}
                className={`flex flex-col items-center gap-2 rounded-lg border p-4 text-center ${
                  wearing ? 'border-2 border-accent bg-accent-soft' : 'border-hairline bg-paper'
                }`}
              >
                <RunnerAvatar
                  runner={r.id}
                  sex={profile.sex}
                  level={progress.level}
                  crop="tile"
                  size={104}
                  decorative
                />
                <p className="font-semibold">{name}</p>
                <p className="text-sm text-muted">{tagline}</p>
                <p className="text-sm font-semibold tabular-nums">
                  {r.price === 0 ? 'Free' : owned ? 'Yours' : `${r.price} coins`}
                </p>
                {wearing ? (
                  <p className="min-h-9 text-sm font-semibold text-accent">Running as this</p>
                ) : owned ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => wear(r.id)}
                    aria-label={`Pick the ${name} to run as`}
                  >
                    Pick
                  </Button>
                ) : (
                  <>
                    <Button
                      variant={short ? 'secondary' : 'primary'}
                      size="sm"
                      onClick={() => buy(r.id)}
                      aria-label={`Unlock the ${name} for ${r.price} coins`}
                    >
                      Unlock
                    </Button>
                    {short ? (
                      <p className="text-xs text-muted">Need {r.price - balance} more</p>
                    ) : null}
                  </>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section
        aria-labelledby="switch-heading"
        className="flex max-w-xl flex-col gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6"
      >
        <div>
          <h2 id="switch-heading" className="text-xl font-bold tracking-tight">
            Switch distance
          </h2>
          <p className="text-muted">
            You’re training for the {distanceClass(profile.distanceClass).label}. After your first
            30 days you can switch for {CLASS_SWITCH_COST} coins.
          </p>
        </div>

        {lock.locked && !lockCheck.ok ? (
          <Notice>{lockCheck.message}</Notice>
        ) : (
          <>
            <SelectField
              id="switch-target"
              label="New distance"
              value={target}
              onChange={(e) => setTarget(e.target.value as DistanceClassId | '')}
            >
              <option value="">Choose a distance</option>
              {DISTANCE_CLASSES.filter((d) => d.id !== profile.distanceClass).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </SelectField>

            {marathonWarning ? (
              <Notice tone="strong">
                <strong>A marathon is a big step without a running base.</strong> Most runners get
                there via 5K, 10K and the half first. You can still switch. It’s your call.
              </Notice>
            ) : null}
            {target === 'marathon' ? <p className="text-sm font-medium">{SAFETY_LINE}</p> : null}

            <div>
              <Button
                onClick={switchClass}
                disabled={busy || !target}
                className="disabled:opacity-50"
              >
                Switch for {CLASS_SWITCH_COST} coins
              </Button>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
