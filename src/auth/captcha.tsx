import { useCallback, useState, type ReactNode } from 'react'
import { TURNSTILE_SITE_KEY } from '../config/turnstile'
import { TurnstileWidget } from './TurnstileWidget'

export interface Captcha {
  /** Put this next to the button. Nothing at all when there is no site key. */
  widget: ReactNode
  /** Send with the request. Undefined when there is no bot check. */
  token: string | undefined
  /** false while the check is still running. */
  ready: boolean
  /** A token works once: call after every attempt to get a fresh one. */
  reset: () => void
}

/** Cloudflare Turnstile, the bot check on sign-up, login and password emails. */
export function useCaptcha(siteKey: string = TURNSTILE_SITE_KEY): Captcha {
  const [token, setToken] = useState<string | null>(null)
  const [round, setRound] = useState(0)
  const reset = useCallback(() => {
    setToken(null)
    setRound((r) => r + 1)
  }, [])
  if (!siteKey) return { widget: null, token: undefined, ready: true, reset }
  return {
    widget: <TurnstileWidget key={round} siteKey={siteKey} onToken={setToken} />,
    token: token ?? undefined,
    ready: token !== null,
    reset,
  }
}

/** What to say when someone presses the button before the check is done. */
export const CAPTCHA_WAIT = 'One moment: we’re still checking that you’re a person.'
