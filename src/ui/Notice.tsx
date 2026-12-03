import type { ReactNode } from 'react'
import { AlertIcon, CheckIcon } from './icons'

/**
 * Short info or friendly warning box: a soft fill and a round icon, never a coloured edge.
 * `strong` is for the few warnings that really matter (e.g. novice + marathon).
 */
export function Notice({
  tone = 'info',
  title,
  children,
}: {
  tone?: 'info' | 'warning' | 'strong'
  title?: string
  children: ReactNode
}) {
  const box = { info: 'bg-accent-soft', warning: 'bg-warning-soft', strong: 'bg-danger-soft' }[tone]
  const mark = { info: 'text-accent', warning: 'text-highlight', strong: 'text-danger' }[tone]
  const Mark = tone === 'info' ? CheckIcon : AlertIcon
  return (
    <div className={`flex items-start gap-3 rounded-md px-4 py-3 text-sm text-ink ${box}`}>
      <span
        className={`flex size-7 shrink-0 items-center justify-center rounded-full bg-paper ${mark}`}
        aria-hidden="true"
      >
        <Mark width="16" height="16" strokeWidth="2.5" />
      </span>
      <div className="min-w-0 self-center">
        {title ? <p className="font-bold">{title}</p> : null}
        {children}
      </div>
    </div>
  )
}
