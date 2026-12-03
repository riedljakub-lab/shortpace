import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../../auth/authContext'
import { shortsStyle } from '../../config/cosmetics'
import { distanceClass } from '../../config/distances'
import { CATEGORIES } from '../../config/terrain'
import { useData } from '../../data/dataContext'
import { afterSave } from '../../data/dataSource'
import { todayIso, WEEKDAYS } from '../../domain/dates'
import { profileGoalCheck, suggestedPace } from '../../domain/goalCheck'
import { formatPace } from '../../domain/pace'
import type { Profile } from '../../domain/types'
import { useProfile } from '../../profile/profileContext'
import { useRuns } from '../../runs/runsContext'
import { Avatar } from '../../ui/Avatar'
import { Button } from '../../ui/Button'
import { CheckboxChips, RadioCards, TextField } from '../../ui/form'
import { Notice } from '../../ui/Notice'
import { useWallet } from '../../wallet/walletContext'
import { BirthYearField } from '../onboarding/BirthYearField'
import { LookFields } from './LookFields'
import {
  applyDraft,
  draftFrom,
  draftToUpdate,
  validateProfile,
  type ProfileDraft,
  type ProfileErrors,
} from './profileDraft'
import { RaceCategoryField } from './RaceCategoryField'

export function ProfilePage() {
  const { profile } = useProfile()
  if (!profile) return <Navigate to="/onboarding" replace />
  return <ProfileForm profile={profile} />
}

function ProfileForm({ profile }: { profile: Profile }) {
  const { saveProfile } = useProfile()
  const { source, reload } = useData()
  const { account, retry } = useAuth()
  const { runs } = useRuns()
  const { wallet } = useWallet()
  const navigate = useNavigate()
  const location = useLocation()
  const inAccount = source.kind === 'account'
  const today = todayIso()
  const [draft, setDraft] = useState<ProfileDraft>(() => draftFrom(profile, account))
  const [errors, setErrors] = useState<ProfileErrors>({})
  const [busy, setBusy] = useState(false)
  const working = useRef(false)
  const mounted = useRef(true)
  const formRef = useRef<HTMLFormElement>(null)
  // Saving reloads the account, so the confirmation travels with the page.
  const [message, setMessage] = useState<{ tone: 'info' | 'warning'; text: string } | null>(() =>
    (location.state as { saved?: boolean } | null)?.saved ? { tone: 'info', text: 'Saved.' } : null,
  )
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const next = applyDraft(profile, draft)
  const check = next ? profileGoalCheck(next, runs, today) : null
  const suggestion = check ? suggestedPace(check) : null

  function update(patch: Partial<ProfileDraft>) {
    setDraft((d) => ({ ...d, ...patch }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !(key in patch))))
    setMessage(null)
  }

  function showErrors(found: ProfileErrors) {
    flushSync(() => setErrors(found))
    const first = formRef.current?.querySelector(
      '[data-invalid] input, [data-invalid] [data-focus-first]',
    )
    if (first instanceof HTMLElement) first.focus()
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (working.current) return
    const found = validateProfile(draft, inAccount)
    if (Object.keys(found).length > 0 || !next) return showErrors(found)
    setErrors({})
    setMessage(null)
    if (!source.bank) {
      afterSave(saveProfile(next), (ok) =>
        setMessage(
          ok
            ? { tone: 'info', text: 'Saved.' }
            : { tone: 'warning', text: 'This browser didn’t let us save your profile.' },
        ),
      )
      return
    }
    working.current = true
    setBusy(true)
    const result = await source.bank
      .updateProfile(draftToUpdate(next, draft, runs, today))
      .catch(() => 'failed' as const)
    working.current = false
    if (!mounted.current) return // someone left or logged out meanwhile
    setBusy(false)
    if (result === 'saved') {
      void navigate('/profile', { replace: true, state: { saved: true } })
      retry() // the name in the header
      reload() // everything else
    } else if (result === 'nickname-taken') {
      showErrors({ nickname: 'That nickname is taken. Please choose another.' })
    } else {
      setMessage({
        tone: 'warning',
        text:
          result === 'has-trainees'
            ? 'You have active trainees, so you stay a coach for now. Nothing was saved.'
            : 'We couldn’t save your changes. They’re still here; please try again.',
      })
    }
  }

  return (
    <form
      ref={formRef}
      onSubmit={(e) => void handleSubmit(e)}
      noValidate
      inert={busy}
      className="mx-auto flex max-w-2xl flex-col gap-10"
    >
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Your profile</h1>

      <section
        aria-labelledby="running-heading"
        className="flex flex-col gap-8 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6"
      >
        <h2 id="running-heading" className="text-xl font-bold tracking-tight">
          You and your running
        </h2>
        {inAccount ? (
          <>
            <TextField
              id="nickname"
              label="Nickname"
              autoComplete="nickname"
              maxLength={40}
              value={draft.nickname}
              onChange={(e) => update({ nickname: e.target.value })}
              error={errors.nickname}
            />
            <TextField
              id="realName"
              label="Real name"
              hint="Only you and your coach see it."
              autoComplete="name"
              maxLength={100}
              value={draft.realName}
              onChange={(e) => update({ realName: e.target.value })}
              error={errors.realName}
            />
          </>
        ) : null}
        <RaceCategoryField
          value={draft.sex}
          onChange={(sex) =>
            update({ sex, look: { ...draft.look, body: sex === 'women' ? 'female' : 'male' } })
          }
          error={errors.sex}
        />
        <BirthYearField
          value={draft.birthYear}
          sex={draft.sex}
          error={errors.birthYear}
          onChange={(birthYear) => update({ birthYear })}
        />
        <div className="flex flex-col gap-3">
          <TextField
            id="goalPace"
            label="Goal pace (min/km)"
            hint={`For the ${distanceClass(profile.distanceClass).label}, like 5:30.`}
            autoComplete="off"
            value={draft.goalPace}
            onChange={(e) => update({ goalPace: e.target.value })}
            error={errors.goalPace}
            className="max-w-56"
          />
          <div role="status">
            {suggestion && draft.goalPace !== formatPace(profile.goalPaceSecPerKm) ? (
              <Notice tone="warning">
                <p>
                  That’s faster than your fitness predicts today. {formatPace(suggestion)} /km would
                  be within reach. You can keep yours.
                </p>
              </Notice>
            ) : null}
          </div>
          <p className="text-sm text-muted">
            Want another distance?{' '}
            <Link to="/shop" className="font-semibold text-accent underline">
              Switch it in the shop
            </Link>
            .
          </p>
        </div>
        <RadioCards
          name="category"
          legend="What do you run?"
          options={CATEGORIES.map((c) => ({ value: c.id, label: c.name, description: c.tagline }))}
          value={draft.category}
          onChange={(category) => update({ category })}
        />
        <CheckboxChips
          name="runDays"
          legend="Which days can you run?"
          hint={
            inAccount
              ? 'This week’s plan stays. Changes start with the next week.'
              : 'Changes your plan straight away.'
          }
          options={WEEKDAYS.map((d) => ({ value: d.id, label: d.label, short: d.short }))}
          values={draft.runDays}
          onChange={(runDays) => update({ runDays })}
          error={errors.runDays}
        />
        {inAccount ? (
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              checked={draft.isCoach}
              onChange={(e) => update({ isCoach: e.target.checked })}
              className="size-5 accent-accent"
            />
            <span className="font-medium">I am also a coach</span>
          </label>
        ) : null}
      </section>

      <section
        aria-labelledby="look-heading"
        className="flex flex-col gap-8 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6 [&_input]:scroll-mt-60"
      >
        <h2 id="look-heading" className="text-xl font-bold tracking-tight">
          Your runner
        </h2>
        <div className="sticky top-0 z-10 -mx-4 flex justify-center border-b border-line bg-canvas py-2">
          <Avatar
            look={draft.look}
            shortsColor={shortsStyle(wallet.equippedShorts).color}
            shortsPattern={shortsStyle(wallet.equippedShorts).pattern}
            className="h-40 w-auto sm:h-52"
          />
        </div>
        <LookFields look={draft.look} onChange={(look) => update({ look })} />
        <p className="text-sm text-muted">
          Shorts live in the{' '}
          <Link to="/shop" className="font-semibold text-accent underline">
            shop
          </Link>
          .
        </p>
      </section>

      <div className="flex flex-col gap-4 border-t border-line pt-6">
        <div role="status">
          {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
        </div>
        <div>
          <Button type="submit" variant="cta" disabled={busy}>
            {busy ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </div>
    </form>
  )
}
