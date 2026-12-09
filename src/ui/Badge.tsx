import type { ReactNode } from 'react'

export type BadgeTone =
  'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'highlight' | 'dashed' | 'solid'

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-canvas text-muted',
  accent: 'bg-accent-soft text-ink',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  /** Needs attention: vermilion dot, danger text (vermilion itself is too light for text). */
  highlight: 'bg-highlight-soft text-danger',
  dashed: 'border border-dashed border-control text-muted',
  solid: 'bg-accent text-on-accent',
}

/** A small pill for a status or a kind. Always a word, never colour alone. */
export function Badge({
  tone = 'neutral',
  dot = false,
  icon,
  children,
}: {
  tone?: BadgeTone
  dot?: boolean
  icon?: ReactNode
  children: ReactNode
}) {
  return (
    <span
      className={`inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[13px] leading-4 font-semibold whitespace-nowrap ${TONES[tone]}`}
    >
      {icon ? (
        <span aria-hidden="true" className="flex">
          {icon}
        </span>
      ) : dot ? (
        <span
          aria-hidden="true"
          className={`size-1.5 rounded-full ${tone === 'highlight' ? 'bg-highlight' : tone === 'accent' ? 'bg-accent' : 'bg-current'}`}
        />
      ) : null}
      {children}
    </span>
  )
}

/** A number in a floating pill, for the app bar. */
export function StatChip({
  icon,
  value,
  label,
  tone = 'neutral',
}: {
  icon?: ReactNode
  value: ReactNode
  label?: string
  tone?: 'neutral' | 'highlight'
}) {
  return (
    <span className="inline-flex h-10 items-center gap-1.5 rounded-full border border-hairline bg-paper pr-3.5 pl-3 text-sm whitespace-nowrap text-muted shadow-card">
      {icon ? (
        <span
          aria-hidden="true"
          className={tone === 'highlight' ? 'text-highlight' : 'text-accent'}
        >
          {icon}
        </span>
      ) : null}
      <strong className="font-bold text-ink tabular-nums">{value}</strong>
      {label ? <span>{label}</span> : null}
    </span>
  )
}
