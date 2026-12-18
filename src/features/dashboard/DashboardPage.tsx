import { Navigate, useLocation } from 'react-router'
import { todayIso } from '../../domain/dates'
import { progression } from '../../domain/levels'
import { plannedRunDays } from '../../domain/dayState'
import { upcomingRaces } from '../../domain/races'
import { usePlanWeeks } from '../../plan/usePlanWeeks'
import { useProfile } from '../../profile/profileContext'
import { useRuns } from '../../runs/runsContext'
import { Notice } from '../../ui/Notice'
import { useWallet } from '../../wallet/walletContext'
import { GettingStarted } from '../onboarding/GettingStarted'
import { LevelUpGate } from '../progress/LevelUpGate'
import { DashboardView } from './DashboardView'
import { useData } from '../../data/dataContext'
import { useLoad } from '../../data/useLoad'

/** Your start page. Default export so the router loads it (and the chart library) on its own. */
export default function DashboardPage() {
  const { profile } = useProfile()
  const { runs } = useRuns()
  const { events } = useWallet()
  const weeks = usePlanWeeks()
  const location = useLocation()
  // Your coach and teammates, as heads. Best effort: no squad is shown when it can't be read.
  const { source } = useData()
  const invites = source.invites
  const squad = useLoad('squad', async () => (invites ? invites.squad() : []))
  // Onboarding sends you here; it says so when this browser couldn't keep your profile.
  const saveFailed = (location.state as { saveFailed?: boolean } | null)?.saveFailed === true

  if (!profile) return <Navigate to="/onboarding" replace />

  const today = todayIso()
  const progress = progression(profile, runs, today, events)
  return (
    <DashboardView
      profile={profile}
      runs={runs}
      today={today}
      progress={progress}
      title="Dashboard"
      planned={plannedRunDays(weeks, profile.classChosenOn)}
      races={upcomingRaces(weeks, today)}
      squad={squad.data ?? undefined}
    >
      {saveFailed ? (
        <Notice tone="warning">
          This browser didn’t let us save your profile (private mode?). It will be gone when you
          close the tab.
        </Notice>
      ) : null}
      <GettingStarted hideable />
      <LevelUpGate level={progress.level} runner={profile.look.runner} sex={profile.sex} />
    </DashboardView>
  )
}
