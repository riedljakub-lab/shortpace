// One day of a plan as a row: the date block, then label and title, distance and time on one line,
// the coach's note under them, and the action on the right (under it on phones). Today is dark.
import type { ReactNode } from 'react'
import { formatShortDate } from '../domain/dates'
import { ClockIcon, HeartPulseIcon, MountainIcon, RulerIcon } from './icons'
import { CoachMark, RunTag, type TagId } from './RunTag'

export function SessionRow({
  tag,
  date,
  title,
  km,
  time,
  note,
  hr,
  climb,
  coach,
  today = false,
  past = false,
  badges,
  children,
}: {
  tag: TagId
  /** ISO date. */
  date: string
  title: string
  km?: string
  time?: string
  note?: string
  /** A coach's heart-rate range, "120–140 bpm", and climb, "300 m". */
  hr?: string
  climb?: string
  /** The whistle's spoken label, when the coach set this session. */
  coach?: string | null
  today?: boolean
  /** Over: drawn quieter. */
  past?: boolean
  badges?: ReactNode
  children?: ReactNode
}) {
  const [dow, dom, month] = formatShortDate(date).split(' ')
  const rest = tag === 'rest'
  const soft = today ? 'text-on-hero-muted' : 'text-muted'
  const numbers = [
    { Icon: RulerIcon, term: 'Distance', text: km && `${km} km` },
    { Icon: ClockIcon, term: 'Time', text: time },
    { Icon: HeartPulseIcon, term: 'Heart rate', text: hr },
    { Icon: MountainIcon, term: 'Climb', text: climb },
  ].filter((n) => n.text)
  return (
    <div
      className={`grid grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-3 rounded-xl p-4 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto] sm:p-5 ${
        today
          ? 'bg-hero text-on-hero shadow-hero'
          : rest
            ? 'border border-dashed border-line'
            : `border border-hairline ${past ? 'bg-canvas' : 'bg-paper'}`
      }`}
    >
      <div
        className={`flex h-14 flex-col items-center justify-center rounded-lg ${
          today ? 'bg-hero-raised' : 'bg-canvas'
        }`}
      >
        <span className={`text-[11px] leading-3.5 font-bold tracking-[0.06em] uppercase ${soft}`}>
          {dow}
        </span>
        <span className="font-display text-xl leading-6 font-bold tabular-nums">
          {dom}
          <span className="sr-only"> {month}</span>
        </span>
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            <p className="flex flex-wrap items-center gap-2">
              <RunTag id={tag} className={today ? 'bg-paper' : ''} />
              {badges}
            </p>
            <p
              className={`font-display text-lg leading-6 font-bold wrap-anywhere ${
                rest && !today ? 'text-muted' : ''
              }`}
            >
              {title}
            </p>
          </div>
          {coach ? (
            <CoachMark label={coach} className={today ? 'bg-hero-raised' : undefined} />
          ) : null}
        </div>
        {numbers.length ? (
          <dl className="flex flex-wrap gap-x-5 gap-y-1">
            {numbers.map(({ Icon, term, text }) => (
              <div key={term} className="flex items-center gap-1.5">
                <dt className={soft}>
                  <Icon width={18} height={18} />
                  <span className="sr-only">{term}</span>
                </dt>
                <dd className="text-lg font-bold tabular-nums">{text}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {note ? (
          <p className={`text-sm leading-relaxed wrap-anywhere whitespace-pre-line ${soft}`}>
            {note}
          </p>
        ) : null}
      </div>

      {children ? (
        <div className="col-start-2 flex flex-wrap items-center gap-2 sm:col-start-3 sm:row-start-1 sm:justify-end">
          {children}
        </div>
      ) : null}
    </div>
  )
}
