import { Link, Navigate } from 'react-router'
import { distanceClass } from '../config/distances'
import { runnerClassName } from '../config/look'
import { classLockStatus } from '../domain/classLock'
import { todayIso, weekdayLabel, WEEKDAYS } from '../domain/dates'
import { formatPace } from '../domain/pace'
import { longestRecentKm } from '../domain/history'
import { SPLIT_FROM_LEVEL } from '../config/levels'
import { progression } from '../domain/levels'
import { usePlanWeeks } from '../plan/usePlanWeeks'
import { weekPlanFor } from '../data/ledger'
import { sessionTarget } from '../features/plan/sessionText'
import { RestDayAlert } from '../features/guard/GuardNotice'
import { LevelUpGate } from '../features/progress/LevelUpGate'
import { ProgressCard } from '../features/progress/ProgressCard'
import { RunnerTypeCard } from '../features/runnerType/RunnerTypeCard'
import { useProfile } from '../profile/profileContext'
import { useRuns } from '../runs/runsContext'
import { shortsStyle } from '../config/cosmetics'
import { coinBalance } from '../domain/wallet'
import { useWallet } from '../wallet/walletContext'
import { Avatar } from '../ui/Avatar'
import { useAchievements } from '../progress/useAchievements'
import { BadgesCard } from '../features/progress/BadgesCard'
import { StreakCard } from '../features/progress/StreakCard'
import { Card, PageHead } from '../ui/Card'
import { PlanIcon } from '../ui/icons'

export function HomePage() {
  const { profile } = useProfile()
  const { runs } = useRuns()
  const { wallet, events } = useWallet()
  const weeks = usePlanWeeks()
  const achievements = useAchievements(weeks)

  // New here? The avatar screen is the first thing you see.
  if (!profile) return <Navigate to="/onboarding" replace />

  const cls = distanceClass(profile.distanceClass)
  const today = todayIso()
  const lock = classLockStatus(profile.classChosenOn, today)
  const todaysSession = weekPlanFor(weeks, {
    profile,
    weekOf: today,
    longestRecentKm: longestRecentKm({ profile, runs, onDate: today }),
  }).days.find((d) => d.date === today)?.session
  const progress = progression(profile, runs, today, events)
  const shorts = shortsStyle(wallet.equippedShorts)
  const days = profile.runDays
    .map((id) => WEEKDAYS.find((d) => d.id === id)?.short ?? id)
    .join(', ')

  return (
    <section className="flex flex-col gap-6">
      <LevelUpGate level={progress.level} />

      <PageHead
        eyebrow={runnerClassName(profile.look)}
        title={`Training for the ${cls.label}`}
        intro={
          <p>
            Goal pace{' '}
            <span className="font-semibold text-ink">
              {formatPace(profile.goalPaceSecPerKm)} /km
            </span>{' '}
            ·{' '}
            <Link
              to="/profile"
              className="font-semibold text-accent underline-offset-4 hover:underline"
            >
              Edit profile
            </Link>
          </p>
        }
      />

      <RestDayAlert />

      <ProgressCard
        progress={progress}
        coinBalance={coinBalance(progress.coins, wallet)}
        art={
          <Avatar
            look={profile.look}
            inseamCm={progress.rung.inseamCm}
            cargoPocket={progress.level === 1 || progress.regress !== null}
            split={progress.level >= SPLIT_FROM_LEVEL}
            shortsColor={shorts.color}
            shortsPattern={shorts.pattern}
            className="h-52 w-auto rounded-lg bg-canvas p-2"
          />
        }
      />

      {todaysSession ? (
        <Card
          title="Today"
          icon={<PlanIcon />}
          action={
            <Link
              to="/"
              className="inline-flex min-h-11 items-center font-semibold text-accent underline-offset-4 hover:underline"
            >
              See your week
            </Link>
          }
        >
          <div>
            <p className="text-lg font-semibold">
              {todaysSession.title}
              {sessionTarget(todaysSession) ? ` · ${sessionTarget(todaysSession)}` : ''}
            </p>
            <p className="text-sm text-muted">{todaysSession.detail}</p>
          </div>
        </Card>
      ) : null}

      {achievements ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <StreakCard week={achievements.week} />
          <BadgesCard badges={achievements.badges} />
        </div>
      ) : null}

      <RunnerTypeCard runs={runs} look={profile.look} />

      <dl className="grid gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:grid-cols-3">
        <div>
          <dt className="text-sm text-muted">Run days</dt>
          <dd className="font-semibold">{days}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Long run</dt>
          <dd className="font-semibold">{weekdayLabel(profile.longRunDay)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Distance class</dt>
          <dd className="font-semibold">
            {lock.locked ? `Locked for ${lock.daysLeft} more days` : 'Switchable (costs coins)'}
          </dd>
        </div>
      </dl>
    </section>
  )
}
