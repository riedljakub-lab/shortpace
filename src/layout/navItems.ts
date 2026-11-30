import { ChartIcon, LogIcon, MessageIcon, PlanIcon } from '../ui/icons'

/** One list feeds both the desktop top nav and the mobile bottom tab bar. Home is the logo. */
export const NAV_ITEMS = [
  { to: '/', label: 'Plan', Icon: PlanIcon },
  { to: '/log', label: 'Log', Icon: LogIcon },
  { to: '/dashboard', label: 'Dashboard', Icon: ChartIcon },
  { to: '/messages', label: 'Messages', Icon: MessageIcon },
] as const
