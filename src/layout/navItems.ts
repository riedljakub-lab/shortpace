import type { ComponentType, SVGProps } from 'react'
import {
  ChartIcon,
  LogIcon,
  MessageIcon,
  PeopleIcon,
  PlanIcon,
  RunnerIcon,
  ShopIcon,
  StopwatchIcon,
} from '../ui/icons'

export interface NavItem {
  to: string
  label: string
  Icon: ComponentType<SVGProps<SVGSVGElement>>
  /** Switches between runner and coach mode. Coaches only, drawn in the attention colour. */
  switch?: boolean
  /** The raised button in the middle of the phone's bar. */
  raised?: boolean
  /** Only in the phone's bar: the desktop's app bar has its own button for it. */
  phoneOnly?: boolean
  /** Needs accounts, so a build without a backend (the live site for now) leaves it out. */
  needsBackend?: boolean
  /** Coach mode: what this tab becomes while a runner is chosen (Templates becomes their Plan). */
  withRunner?: string
}

/** One list feeds both the desktop top nav and the mobile bottom tab bar. Home is your runner. */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Dashboard', Icon: ChartIcon },
  { to: '/plan', label: 'Plan', Icon: PlanIcon },
  { to: '/log', label: 'Log', Icon: LogIcon, raised: true },
  { to: '/messages', label: 'Messages', Icon: MessageIcon, needsBackend: true },
  { to: '/coach', label: 'Coach', Icon: StopwatchIcon, switch: true },
  // Instead of the switch, for everyone who isn't a coach: five tabs keep Log in the middle.
  { to: '/shop', label: 'Shop', Icon: ShopIcon, phoneOnly: true },
]

export const COACH_NAV_ITEMS: readonly NavItem[] = [
  { to: '/coach', label: 'Dashboard', Icon: ChartIcon },
  // The coach's own library. With a runner chosen, the same tab is that runner's plan.
  { to: '/coach/templates', label: 'Templates', Icon: PlanIcon, withRunner: 'Plan' },
  // The whole squad: lets go of the runner the coach was looking at. Once there, it leads to Plan.
  { to: '/coach', label: 'Squad', Icon: PeopleIcon, raised: true },
  { to: '/coach/messages', label: 'Messages', Icon: MessageIcon, needsBackend: true },
  { to: '/', label: 'My stats', Icon: RunnerIcon, switch: true },
]

/**
 * The tabs this person sees: the switch only for coaches, Messages only where accounts exist.
 * `runnerPaths`: a coach who has chosen a runner gets that runner's pages behind the same
 * tabs; with none chosen, Squad leads on to the plans.
 */
export function navItemsFor(
  coachMode: boolean,
  isCoach: boolean,
  hasBackend: boolean,
  runnerPaths?: Partial<Record<string, string>>,
): readonly NavItem[] {
  return (coachMode ? COACH_NAV_ITEMS : NAV_ITEMS)
    .filter(
      (i) => (!i.switch || isCoach) && !(i.phoneOnly && isCoach) && (hasBackend || !i.needsBackend),
    )
    .map((i) => {
      if (i.switch) return i
      const label = i.withRunner && runnerPaths?.[i.withRunner] ? i.withRunner : i.label
      return { ...i, label, to: runnerPaths?.[label] ?? i.to }
    })
}
