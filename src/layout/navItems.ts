import type { ComponentType, SVGProps } from 'react'
import { ChartIcon, LogIcon, MessageIcon, PlanIcon, RunnerIcon, StopwatchIcon } from '../ui/icons'

export interface NavItem {
  to: string
  label: string
  Icon: ComponentType<SVGProps<SVGSVGElement>>
  /** Switches between runner and coach mode. Coaches only, drawn in the attention colour. */
  switch?: boolean
}

/** One list feeds both the desktop top nav and the mobile bottom tab bar. Home is your runner. */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Dashboard', Icon: ChartIcon },
  { to: '/plan', label: 'Plan', Icon: PlanIcon },
  { to: '/log', label: 'Log', Icon: LogIcon },
  { to: '/messages', label: 'Messages', Icon: MessageIcon },
  { to: '/coach', label: 'Coach', Icon: StopwatchIcon, switch: true },
]

export const COACH_NAV_ITEMS: readonly NavItem[] = [
  { to: '/coach', label: 'Dashboard', Icon: ChartIcon },
  { to: '/coach/plan', label: 'Plan', Icon: PlanIcon },
  { to: '/coach/messages', label: 'Messages', Icon: MessageIcon },
  { to: '/', label: 'My stats', Icon: RunnerIcon, switch: true },
]

/** The tabs this person sees: the switch only for coaches. */
export function navItemsFor(coachMode: boolean, isCoach: boolean): readonly NavItem[] {
  return (coachMode ? COACH_NAV_ITEMS : NAV_ITEMS).filter((i) => !i.switch || isCoach)
}
