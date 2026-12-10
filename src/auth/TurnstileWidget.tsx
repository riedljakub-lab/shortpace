import { useEffect, useRef, useState } from 'react'

/** The part of Cloudflare's script we use. */
interface TurnstileApi {
  render: (
    el: HTMLElement,
    options: {
      sitekey: string
      callback: (token: string) => void
      'expired-callback': () => void
      'error-callback': () => void
    },
  ) => string
  remove: (id: string) => void
  reset: (id: string) => void
}
declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let loading: Promise<TurnstileApi> | null = null

/** Loads Cloudflare's script once, and only on the pages that ask for it. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.async = true
    script.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error('no api'))
    script.onerror = () => {
      loading = null
      reject(new Error('blocked'))
    }
    document.head.append(script)
  })
  return loading
}

/** Cloudflare's "are you a person" box. Loads its script only where it is shown. */
export function TurnstileWidget({
  siteKey,
  onToken,
}: {
  siteKey: string
  onToken: (t: string | null) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  // blocked: the script never arrived. failed: it ran, but the check didn't pass.
  const [problem, setProblem] = useState<'blocked' | 'failed' | null>(null)
  const again = useRef<(() => void) | null>(null)
  useEffect(() => {
    let id: string | null = null
    let api: TurnstileApi | null = null
    let live = true
    loadTurnstile()
      .then((t) => {
        if (!live || !box.current) return
        api = t
        id = t.render(box.current, {
          sitekey: siteKey,
          callback: (token) => {
            setProblem(null)
            onToken(token)
          },
          'expired-callback': () => onToken(null),
          'error-callback': () => {
            onToken(null)
            setProblem('failed')
          },
        })
        const widget = id
        again.current = () => {
          setProblem(null)
          t.reset(widget)
        }
      })
      .catch(() => live && setProblem('blocked'))
    return () => {
      live = false
      if (api && id) api.remove(id)
    }
  }, [siteKey, onToken])
  return (
    <div className="flex flex-col gap-1">
      <div ref={box} />
      <div role="alert">
        {problem === 'blocked' ? (
          <p className="text-sm font-medium text-danger">
            The check that you’re a person didn’t load. Turn off any blocker for
            challenges.cloudflare.com and reload the page.
          </p>
        ) : problem === 'failed' ? (
          <p className="text-sm font-medium text-danger">
            The check that you’re a person didn’t go through.{' '}
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => again.current?.()}
            >
              Try again
            </button>
          </p>
        ) : null}
      </div>
    </div>
  )
}
