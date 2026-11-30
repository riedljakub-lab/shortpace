import { ChartIcon, LogIcon, MessageIcon, PeopleIcon, PlanIcon } from '../ui/icons'

/** One list feeds both the desktop top nav and the mobile bottom tab bar. Home is the logo. */
export const NAV_ITEMS = [
  { to: '/', label: 'Plan', Icon: PlanIcon },
  { to: '/log', label: 'Log', Icon: LogIcon },
  { to: '/dashboard', label: 'Dashboard', Icon: ChartIcon },
  { to: '/messages', label: 'Messages', Icon: MessageIcon },
] as const

export const COACH_NAV_ITEMS = [
  { to: '/coach', label: 'Trainees', Icon: PeopleIcon },
  { to: '/coach/plan', label: 'Plan', Icon: PlanIcon },
  { to: '/coach/messages', label: 'Messages', Icon: MessageIcon },
  { to: '/coach/dashboard', label: 'Dashboard', Icon: ChartIcon },
] as const
