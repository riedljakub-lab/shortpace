import type { ComponentType, SVGProps } from 'react'
import { ChartIcon, LogIcon, MessageIcon, PlanIcon, RunnerIcon, StopwatchIcon } from '../ui/icons'

export interface NavItem {
  to: string
  label: string
  Icon: ComponentType<SVGProps<SVGSVGElement>>
  /** Switches between runner and coach mode. Coaches only, drawn in the attention colour. */
  switch?: boolean
  /** Needs accounts, so a build without a backend (the live site for now) leaves it out. */
  needsBackend?: boolean
}

/** One list feeds both the desktop top nav and the mobile bottom tab bar. Home is your runner. */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Dashboard', Icon: ChartIcon },
  { to: '/plan', label: 'Plan', Icon: PlanIcon },
  { to: '/log', label: 'Log', Icon: LogIcon },
  { to: '/messages', label: 'Messages', Icon: MessageIcon, needsBackend: true },
  { to: '/coach', label: 'Coach', Icon: StopwatchIcon, switch: true },
]

export const COACH_NAV_ITEMS: readonly NavItem[] = [
  { to: '/coach', label: 'Dashboard', Icon: ChartIcon },
  { to: '/coach/plan', label: 'Plan', Icon: PlanIcon },
  { to: '/coach/messages', label: 'Messages', Icon: MessageIcon, needsBackend: true },
  { to: '/', label: 'My stats', Icon: RunnerIcon, switch: true },
]

/**
 * The tabs this person sees: the switch only for coaches, Messages only where accounts exist.
 * `runnerPaths`: a coach who has chosen a runner gets that runner's pages behind the same tabs.
 */
export function navItemsFor(
  coachMode: boolean,
  isCoach: boolean,
  hasBackend: boolean,
  runnerPaths?: Partial<Record<string, string>>,
): readonly NavItem[] {
  return (coachMode ? COACH_NAV_ITEMS : NAV_ITEMS)
    .filter((i) => (!i.switch || isCoach) && (hasBackend || !i.needsBackend))
    .map((i) => (i.switch ? i : { ...i, to: runnerPaths?.[i.label] ?? i.to }))
}
