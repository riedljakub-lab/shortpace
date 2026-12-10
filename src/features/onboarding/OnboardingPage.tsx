import { useEffect, useRef, useState, type ComponentType, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { Navigate, useNavigate } from 'react-router'
import { useAuth } from '../../auth/authContext'
import { EMPTY_WALLET } from '../../domain/wallet'
import { useWallet } from '../../wallet/walletContext'
import { LogoTile, Slogan } from '../../ui/Logo'
import { Notice } from '../../ui/Notice'
import { afterSave } from '../../data/dataSource'
import { useRuns } from '../../runs/runsContext'
import { useProfile } from '../../profile/profileContext'
import { Button } from '../../ui/Button'
import {
  draftToAccount,
  draftRuns,
  draftToProfile,
  INITIAL_DRAFT,
  stepsFor,
  validateStep,
  type DraftErrors,
  type OnboardingDraft,
  type StepId,
} from './draft'
import type { StepProps } from './stepProps'
import { CAPTCHA_WAIT, useCaptcha } from '../../auth/captcha'
import { CheckEmail } from './CheckEmail'
import { CheckStep } from './steps/CheckStep'
import { ConfirmStep } from './steps/ConfirmStep'
import { DataStep } from './steps/DataStep'
import { FitnessStep } from './steps/FitnessStep'
import { GoalStep } from './steps/GoalStep'
import { LoginStep } from './steps/LoginStep'
import { RunnerStep } from './steps/RunnerStep'
import { ScheduleStep } from './steps/ScheduleStep'

const STEPS: Record<
  StepId,
  {
    title: string
    intro?: string
    Component: ComponentType<StepProps & { online: boolean }>
  }
> = {
  runner: {
    title: 'Your runner',
    intro: 'The length of the shorts is earned: they get shorter as your pace gets faster.',
    Component: RunnerStep,
  },
  goal: { title: 'Your goal', Component: GoalStep },
  data: { title: 'Your running', Component: DataStep },
  schedule: { title: 'Age and schedule', Component: ScheduleStep },
  fitness: {
    title: 'Where are you starting from?',
    intro: 'Honest answers keep your plan safe.',
    Component: FitnessStep,
  },
  check: {
    title: 'Reality check',
    intro: 'How your goal compares with your current fitness. Nothing here blocks you.',
    Component: CheckStep,
  },
  login: {
    title: 'Create your login',
    intro: 'First, your login. After this, your runner is yours on any device.',
    Component: LoginStep,
  },
  confirm: {
    title: 'Almost there',
    intro: 'Last step. One thing to confirm, then your account is made.',
    Component: ConfirmStep,
  },
}

export function OnboardingPage() {
  const { profile, saveProfile } = useProfile()
  const { addRuns } = useRuns()
  const { saveWallet } = useWallet()
  const { status, signUp, createAccount, leaveOnboarding, nicknameFree } = useAuth()
  // Without a backend (tests, the public demo) answers stay in this browser and there's no login.
  const online = status === 'out' || status === 'in'
  const [busy, setBusy] = useState(false)
  const working = useRef(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  // Made a login here without email checks, or logged in already (maybe by the emailed link,
  // opened in another tab). Either way there is no login left to make.
  const [loginMade, setLoginMade] = useState(false)
  const loginExists = loginMade || status === 'in'
  // The address a confirmation link was sent to, while we wait for it to be clicked.
  const [waitingFor, setWaitingFor] = useState<string | null>(null)
  // The bot check on the login step (nothing without a site key).
  const captcha = useCaptcha()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<OnboardingDraft>(INITIAL_DRAFT)
  const steps = stepsFor(draft, online, loginExists)
  const [stepIndex, setStepIndex] = useState(0)
  const [errors, setErrors] = useState<DraftErrors>({})
  const formRef = useRef<HTMLFormElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const isFirstRender = useRef(true)

  useEffect(() => leaveOnboarding, [leaveOnboarding])

  // On every step change, move focus to the new title so screen readers announce it.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    headingRef.current?.focus()
  }, [stepIndex])

  // Already onboarded (e.g. typed the URL): no second chance to change class during the lock.
  // Logged out with a backend, old data in this browser doesn't stop you making an account.
  if (profile && status !== 'out') return <Navigate to="/" replace state={{ saveFailed }} />
  if (waitingFor && !loginExists) {
    return <CheckEmail email={waitingFor} onChangeEmail={() => setWaitingFor(null)} />
  }

  const stepId = steps[stepIndex] ?? 'runner'
  const { title, intro, Component } = STEPS[stepId]
  const isLast = stepIndex === steps.length - 1

  function update(patch: Partial<OnboardingDraft>) {
    setDraft((d) => ({ ...d, ...patch }))
    // Clear the error of any field the user just changed.
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !(key in patch))))
  }

  function showErrors(found: DraftErrors) {
    flushSync(() => setErrors(found)) // render the errors now, so we can focus them
    const firstInvalid = formRef.current?.querySelector(
      '[data-invalid] input, [data-invalid] select, [data-invalid] [data-focus-first]',
    )
    if (firstInvalid instanceof HTMLElement) firstInvalid.focus()
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (working.current) return // a ref: a fast double press comes before the re-render
    const found = validateStep(stepId, draft, online)
    if (Object.keys(found).length > 0) return showErrors(found)
    setErrors({})
    setProblem(null)
    if (!online) {
      if (isLast) finishInBrowser()
      else setStepIndex((i) => i + 1)
      return
    }
    working.current = true
    setBusy(true)
    try {
      if (isLast) await finishOnline()
      else if (stepId === 'login') await makeLogin()
      else if (stepId === 'runner' && !(await nicknameFree(draft.nickname.trim()))) {
        setBusy(false)
        showErrors({ nickname: 'That nickname is taken. Please choose another.' })
      } else setStepIndex((i) => i + 1)
    } catch {
      setProblem('We couldn’t reach the server. Your answers are still here; please try again.')
    } finally {
      working.current = false
      setBusy(false)
    }
  }

  /** Step one. The steps list shrinks once the login exists, so the index stays at 0. */
  async function makeLogin() {
    if (!captcha.ready) return setProblem(CAPTCHA_WAIT)
    const result = await signUp(draft.email, draft.password, captcha.token)
    captcha.reset() // a check is good for one try
    if (result.error) return setProblem(result.error)
    update({ password: '' }) // never keep a password around
    if (result.needsConfirmation) setWaitingFor(draft.email.trim())
    else setLoginMade(true)
  }

  async function finishOnline() {
    const result = await createAccount(draftToAccount(draft))
    if (!result.error) {
      void navigate('/', { replace: true })
    } else if (result.nicknameTaken) {
      setStepIndex(steps.indexOf('runner'))
      setErrors({ nickname: result.error })
    } else setProblem(result.error)
  }

  function finishInBrowser() {
    saveWallet(EMPTY_WALLET)
    if (draft.hasData) afterSave(addRuns(draftRuns(draft)), () => undefined)
    afterSave(saveProfile(draftToProfile(draft)), (saved) => {
      setSaveFailed(!saved) // the redirect above carries it to the plan
    })
  }

  function handleBack() {
    setErrors({})
    setProblem(null)
    setStepIndex((i) => Math.max(0, i - 1))
  }

  return (
    <form
      ref={formRef}
      onSubmit={(e) => void handleSubmit(e)}
      inert={busy}
      noValidate
      className="mx-auto flex max-w-2xl flex-col gap-6 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-8"
    >
      {stepIndex === 0 ? (
        <div className="flex items-center gap-4">
          <LogoTile size="lg" />
          <Slogan />
        </div>
      ) : null}
      <div>
        <p className="text-xs font-semibold tracking-[0.08em] text-muted uppercase">
          Step {stepIndex + 1} of {steps.length}
        </p>
        <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${((stepIndex + 1) / steps.length) * 100}%` }}
          />
        </div>
      </div>

      <header>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-3xl font-bold tracking-tight outline-none sm:text-4xl"
        >
          {title}
        </h1>
        {intro ? <p className="mt-2 text-muted">{intro}</p> : null}
      </header>

      <Component draft={draft} update={update} errors={errors} online={online} />
      {stepId === 'login' ? captcha.widget : null}

      <div role="alert" className="empty:absolute">
        {problem ? <Notice tone="warning">{problem}</Notice> : null}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-hairline pt-6">
        {stepIndex > 0 ? (
          <Button variant="secondary" onClick={handleBack}>
            Back
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" variant="cta" disabled={busy}>
          {busy ? 'One moment…' : isLast ? (online ? 'Create account' : 'Finish') : 'Next'}
        </Button>
      </div>
    </form>
  )
}
