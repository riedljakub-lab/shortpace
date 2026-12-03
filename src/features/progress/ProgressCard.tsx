import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { regressMessage, type Progression } from '../../domain/levels'
import { formatKm } from '../../domain/pace'
import { Eyebrow } from '../../ui/Card'
import { Notice } from '../../ui/Notice'

/**
 * Home's hero: the shorts you've earned, XP, coins, and exactly what the next level needs.
 * `art` is the runner, shown on the right.
 */
export function ProgressCard({
  progress,
  coinBalance,
  art,
}: {
  progress: Progression
  /** Earned coins minus what you've spent in the shop. */
  coinBalance: number
  art?: ReactNode
}) {
  const { rung, next, regress } = progress
  const met = next?.requirements.filter((r) => r.met).length ?? 0
  return (
    <section
      aria-labelledby="progress-heading"
      className="relative flex min-w-0 flex-col gap-5 overflow-hidden rounded-xl bg-hero p-6 text-on-hero shadow-hero"
    >
      <span
        className="pointer-events-none absolute -top-50 -right-30 size-105 rounded-full bg-hero-raised opacity-90 blur-[60px]"
        aria-hidden="true"
      />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Eyebrow onHero>Your shorts</Eyebrow>
          <h2 id="progress-heading" className="font-display text-2xl font-bold tracking-tight">
            Level {progress.level} · {rung.name}
          </h2>
          <p className="flex items-baseline gap-1.5">
            <span className="sr-only">{formatKm(rung.inseamCm)} cm inseam</span>
            <span
              aria-hidden="true"
              className="font-display text-5xl leading-none font-extrabold tracking-tighter tabular-nums sm:text-6xl"
            >
              {formatKm(rung.inseamCm)}
            </span>
            <span aria-hidden="true" className="font-semibold text-on-hero-muted">
              cm inseam
            </span>
          </p>
          <dl className="mt-3 flex gap-8">
            <div>
              <dt className="text-sm text-on-hero-muted">XP</dt>
              <dd className="font-display text-2xl font-bold tabular-nums">{progress.xp}</dd>
            </div>
            <div>
              <dt className="text-sm text-on-hero-muted">Coins</dt>
              <dd className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-display text-2xl font-bold tabular-nums">{coinBalance}</span>
                <Link
                  to="/shop"
                  className="text-sm font-semibold text-on-hero underline underline-offset-4"
                >
                  Shop
                </Link>
              </dd>
            </div>
          </dl>
        </div>
        {art ? <div className="mx-auto shrink-0 sm:mx-0">{art}</div> : null}
      </div>

      {regress ? (
        <div className="relative">
          <Notice tone="warning">
            <strong>Cargo pocket alert.</strong> {regressMessage(regress)}
          </Notice>
        </div>
      ) : null}

      {next ? (
        <div className="relative flex flex-col gap-3 rounded-lg border border-hero-line bg-hero-raised p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-semibold">
              Next: {next.rung.name} ({formatKm(next.rung.inseamCm)} cm)
            </h3>
            <p className="text-sm text-on-hero-muted tabular-nums">
              {met} of {next.requirements.length} done
            </p>
          </div>
          <ul aria-label="What the next level needs" className="flex flex-col gap-2">
            {next.requirements.map((req) => (
              <li key={req.label} className="flex items-start gap-2 text-sm">
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    req.met ? 'bg-on-hero text-hero' : 'border border-on-hero-muted'
                  }`}
                >
                  {req.met ? '✓' : ''}
                </span>
                <span>
                  <span className="sr-only">{req.met ? 'Done: ' : 'Not yet: '}</span>
                  {req.label}: <span className="font-semibold tabular-nums">{req.have}</span>{' '}
                  <span className="text-on-hero-muted">(need {req.need})</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="relative font-semibold">Top of the ladder. The Record Ghost has company.</p>
      )}
    </section>
  )
}
