import { useId, type ReactNode } from 'react'
import { LogoMark } from './Logo'
import { useDragX, type DragX } from './useDragX'

/*
 * Layout parts from the ShortPace design system. Light cards with large soft corners on a bone
 * page, one dark hero card per screen, uppercase eyebrows over titles and numbers.
 */

/** The card look, for elements that can't be a <Card> (a link, a list item). */
export const CARD = 'rounded-xl border border-hairline bg-surface shadow-card'

type Heading = 'h2' | 'h3'

/**
 * Everything that isn't the hero. With a `title` the card is a labelled section; `action` sits
 * top-right, `foot` below a hairline. `compact` for cards inside grids.
 */
export function Card({
  title,
  subtitle,
  icon,
  action,
  foot,
  compact = false,
  as: H = 'h2',
  id,
  label,
  className = '',
  children,
}: {
  title?: ReactNode
  subtitle?: ReactNode
  icon?: ReactNode
  action?: ReactNode
  foot?: ReactNode
  compact?: boolean
  as?: Heading
  /** Id for the heading, so the section is named by it. */
  id?: string
  /** Name for a card without a visible title. */
  label?: string
  className?: string
  children?: ReactNode
}) {
  const auto = useId()
  const headingId = title ? (id ?? auto) : undefined
  return (
    <section
      aria-labelledby={headingId}
      aria-label={title ? undefined : label}
      className={`${CARD} flex min-w-0 flex-col ${compact ? 'gap-3 p-4' : 'gap-4 p-5'} ${className}`}
    >
      {title ? (
        <div className="flex flex-wrap items-start gap-3">
          {icon ? (
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent"
              aria-hidden="true"
            >
              {icon}
            </span>
          ) : null}
          <div className="min-w-48 flex-1">
            <H id={headingId} className="text-base font-semibold">
              {title}
            </H>
            {subtitle ? <p className="text-sm text-muted">{subtitle}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      {children}
      {foot ? (
        <div className="flex flex-wrap gap-6 border-t border-hairline pt-4">{foot}</div>
      ) : null}
    </section>
  )
}

/** Small uppercase label above a title or number. */
export function Eyebrow({ children, onHero = false }: { children: ReactNode; onHero?: boolean }) {
  return (
    <p
      className={`text-xs font-semibold tracking-[0.08em] uppercase ${onHero ? 'text-on-hero-muted' : 'text-muted'}`}
    >
      {children}
    </p>
  )
}

export type Stat = { label: string; value: ReactNode; unit?: string }

/** Up to three numbers in a raised strip, e.g. on the right of the page head. */
export function StatStrip({ items, label }: { items: Stat[]; label?: string }) {
  return (
    <dl
      aria-label={label}
      className="flex rounded-lg border border-hairline bg-paper py-3 shadow-card"
    >
      {items.map((it) => (
        <div
          key={it.label}
          className="min-w-0 flex-1 px-4 not-first:border-l not-first:border-line sm:min-w-28 sm:px-5"
        >
          <dt className="text-sm text-muted">{it.label}</dt>
          <dd className="mt-0.5 font-display text-2xl font-bold tracking-tight tabular-nums">
            {it.value}
            {it.unit ? (
              <span className="ml-0.5 font-sans text-sm font-semibold tracking-normal text-muted">
                {it.unit}
              </span>
            ) : null}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * Top of every screen: eyebrow, the one display title (h1) and up to three numbers.
 * `aside` replaces the numbers with something else (a link, a button).
 */
export function PageHead({
  eyebrow,
  title,
  id,
  intro,
  stats,
  aside,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  id?: string
  intro?: ReactNode
  stats?: Stat[]
  aside?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 flex-col gap-1.5">
        {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
        <h1
          id={id}
          tabIndex={-1}
          className="font-display text-3xl font-bold tracking-tight wrap-anywhere outline-none sm:text-4xl"
        >
          {title}
        </h1>
        {intro ? <div className="max-w-prose text-muted">{intro}</div> : null}
      </div>
      {stats?.length ? <StatStrip items={stats} /> : null}
      {aside ?? null}
    </div>
  )
}

/**
 * The one dark card per screen, with the number that answers the screen. `meta` sits under the
 * number (a baseline, a bar), `panel` on the right, `children` below (usually a TrendLine).
 */
export function HeroCard({
  label,
  head,
  eyebrow,
  value,
  unit,
  meta,
  panel,
  panelTone = 'raised',
  drag,
  children,
}: {
  label: string
  /** Above everything: e.g. the page's heading and a week picker. */
  head?: ReactNode
  eyebrow?: ReactNode
  value: ReactNode
  unit?: ReactNode
  meta?: ReactNode
  panel?: ReactNode
  /** 'deep' is darker, so big vermilion text on it keeps 3:1. */
  panelTone?: 'raised' | 'deep'
  /** What a sideways drag does, e.g. step a week. Needs buttons that do the same. */
  drag?: DragX
  children?: ReactNode
}) {
  const { content, handlers } = useDragX(drag)
  return (
    <section
      aria-label={label}
      {...handlers}
      className={`relative min-w-0 overflow-hidden rounded-xl bg-hero p-6 text-on-hero shadow-hero ${
        drag ? 'cursor-grab touch-pan-y select-none active:cursor-grabbing' : ''
      }`}
    >
      <span
        className="pointer-events-none absolute -top-50 -right-30 size-105 rounded-full bg-hero-raised opacity-90 blur-[60px]"
        aria-hidden="true"
      />
      <div ref={content} className="relative flex flex-col gap-5">
        {head ? <div className="relative">{head}</div> : null}
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            {eyebrow ? <Eyebrow onHero>{eyebrow}</Eyebrow> : null}
            <p className="mt-1.5 flex flex-wrap items-baseline gap-1.5">
              <span className="font-display text-5xl leading-none font-extrabold tracking-tighter tabular-nums sm:text-6xl">
                {value}
              </span>
              {unit ? ' ' : null}
              {unit ? <span className="font-semibold text-on-hero-muted">{unit}</span> : null}
            </p>
            {meta ? (
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-on-hero-muted">
                {meta}
              </div>
            ) : null}
          </div>
          {panel ? (
            <div
              className={`min-w-48 rounded-lg border border-hero-line px-4 py-3 ${panelTone === 'deep' ? 'bg-hero' : 'bg-hero-raised'}`}
            >
              {panel}
            </div>
          ) : null}
        </div>
        {children ? <div className="relative">{children}</div> : null}
      </div>
    </section>
  )
}

/** The vermilion bar on the hero: how far along, with the value for screen readers. */
export function HeroBar({ value, goal, label }: { value: number; goal: number; label: string }) {
  const pct = goal > 0 ? Math.max(0, Math.min(1, value / goal)) : 0
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={goal}
      aria-valuenow={value}
      className="block h-1.5 w-36 overflow-hidden rounded-full bg-hero-line"
    >
      <span
        className="block h-full rounded-full bg-highlight"
        style={{ width: `${Math.round(pct * 100)}%` }}
      />
    </span>
  )
}

/** Nothing here yet: says what it is and what to do next. */
export function EmptyState({
  title,
  action,
  children,
  as: H = 'h2',
  icon,
}: {
  title: string
  action?: ReactNode
  children?: ReactNode
  as?: Heading
  icon?: ReactNode
}) {
  return (
    <section className="flex flex-col items-center gap-3 rounded-xl border-[1.5px] border-dashed border-control px-6 py-12 text-center">
      <span
        className="flex size-14 items-center justify-center rounded-full bg-accent-soft text-highlight"
        aria-hidden="true"
      >
        {icon ?? <LogoMark className="size-7.5" />}
      </span>
      <H className="text-lg font-semibold">{title}</H>
      {children ? <div className="max-w-[36ch] text-muted">{children}</div> : null}
      {action ?? null}
    </section>
  )
}
