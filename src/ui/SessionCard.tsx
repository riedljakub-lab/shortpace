// One session, the same everywhere: label and date, title, distance and time, the coach's note,
// then whatever you can do about it. Today's is dark; rest days stay quiet.
import type { ReactNode } from 'react'
import { ClockIcon, RulerIcon } from './icons'
import { CoachMark, RunTag, type TagId } from './RunTag'

export function SessionCard({
  tag,
  date,
  title,
  headingId,
  km,
  time,
  note,
  coach,
  dark = false,
  badges,
  children,
}: {
  tag: TagId
  date: string
  title: string
  /** Makes the title a heading, for a card that is its own region. */
  headingId?: string
  km?: string
  time?: string
  note?: string
  /** The whistle's spoken label, when the coach set this session. */
  coach?: string | null
  dark?: boolean
  badges?: ReactNode
  children?: ReactNode
}) {
  const rest = tag === 'rest'
  const soft = dark ? 'text-on-hero-muted' : 'text-muted'
  const Title = headingId ? 'h2' : 'p'
  const numbers = [
    { Icon: RulerIcon, term: 'Distance', text: km && `${km} km` },
    { Icon: ClockIcon, term: 'Time', text: time },
  ].filter((n) => n.text)
  return (
    <div
      className={`flex flex-col gap-4 rounded-xl p-5 sm:p-6 ${
        dark
          ? 'bg-hero text-on-hero shadow-hero'
          : rest
            ? 'border border-dashed border-line'
            : 'border border-hairline bg-paper'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <p className={`flex flex-wrap items-center gap-2 text-sm font-semibold ${soft}`}>
            <RunTag id={tag} className={dark ? 'bg-paper' : ''} />
            {date}
            {badges}
          </p>
          <Title
            id={headingId}
            className={`font-display text-2xl font-bold tracking-tight wrap-anywhere ${
              rest && !dark ? 'text-muted' : ''
            }`}
          >
            {title}
          </Title>
        </div>
        {coach ? <CoachMark label={coach} className={dark ? 'bg-hero-raised' : undefined} /> : null}
      </div>
      {numbers.length ? (
        <dl className="flex flex-col gap-2">
          {numbers.map(({ Icon, term, text }) => (
            <div key={term} className="flex items-center gap-3">
              <dt className={soft}>
                <Icon width={22} height={22} />
                <span className="sr-only">{term}</span>
              </dt>
              <dd className="font-display text-3xl font-bold tracking-tight tabular-nums">
                {text}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {note ? (
        <p
          className={`leading-relaxed wrap-anywhere whitespace-pre-line ${rest ? `text-sm ${soft}` : ''}`}
        >
          {note}
        </p>
      ) : null}
      {children}
    </div>
  )
}
