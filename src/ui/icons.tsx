import type { ReactNode, SVGProps } from 'react'
import type { Category } from '../config/terrain'

// Simple line icons. Decorative by default (aria-hidden); the text next to them is the label.
type IconProps = SVGProps<SVGSVGElement>

function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  )
}

export function MessageIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 5h16v11H10l-5 4v-4H4Z" />
    </Icon>
  )
}

export function PlanIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </Icon>
  )
}

export function LogIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </Icon>
  )
}

export function ChartIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 20V4M4 20h16" />
      <path d="m7 15 4-4 3 3 5-6" />
    </Icon>
  )
}

/** A shopping bag: the Shop. */
export function ShopIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 8h14l-1 12H6L5 8Z" />
      <path d="M9 10V7a3 3 0 0 1 6 0v3" />
    </Icon>
  )
}

/** Zone 2: a heart-rate zone, so a heart with a calm pulse. */
export function HeartPulseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 20.5 4.6 13.3a4.7 4.7 0 0 1 7.4-5.9 4.7 4.7 0 0 1 7.4 5.9Z" />
      <path d="M8 13h2l1-2 2 4 1-2h2" />
    </Icon>
  )
}

/** Long: a road to the horizon. */
export function RoadIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 21 9 3M19 21 15 3M12 5v2M12 11v2M12 17v2" />
    </Icon>
  )
}

/** Intervals: again and again. */
export function RepeatIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M17 3l3 3-3 3" />
      <path d="M4 11v-1a4 4 0 0 1 4-4h12M7 21l-3-3 3-3" />
      <path d="M20 13v1a4 4 0 0 1-4 4H4" />
    </Icon>
  )
}

/** Hills. */
export function MountainIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m3 19 6-11 4 7 2-3 6 7H3Z" />
    </Icon>
  )
}

/** Sprints. */
export function BoltIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
    </Icon>
  )
}

/** The coach: a whistle. */
export function WhistleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="8.5" cy="14.5" r="5.5" />
      <path d="M8.5 9H21v4h-7.2M5 4l1.500 2.500M10 3v3" />
      <circle cx="8.5" cy="14.5" r="1" />
    </Icon>
  )
}

export function RulerIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4" />
    </Icon>
  )
}

export function ClockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Icon>
  )
}

export function GearIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </Icon>
  )
}

export function PeopleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5c2 .8 3.5 2.6 3.5 5.5" />
    </Icon>
  )
}

/** A stopwatch, drawn bold. */
export function StopwatchIcon(props: IconProps) {
  return (
    <Icon strokeWidth="2.25" {...props}>
      <circle cx="12" cy="14" r="7.5" />
      <path d="M9.5 2.5h5M12 2.5v4M12 14V9.5M18.5 6.5l1.5 1.5" />
    </Icon>
  )
}

export function RunnerIcon(props: IconProps) {
  return (
    <Icon strokeWidth="2.25" {...props}>
      <circle cx="15" cy="4.5" r="2" />
      <path d="m5 10 4-3 4 1-3 5 4 3v5M10 13l-2 4H4M13 8l2 3h4" />
    </Icon>
  )
}

// Added with the design system, same drawing rules.
export function ChevronLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m15 18-6-6 6-6" />
    </Icon>
  )
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m9 18 6-6-6-6" />
    </Icon>
  )
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6 9 6 6 6-6" />
    </Icon>
  )
}

export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </Icon>
  )
}

export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  )
}

export function ShareIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 15V4M8 8l4-4 4 4M6 12H5v8h14v-8h-1" />
    </Icon>
  )
}

export function FlagIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 21V4M5 5h13l-2.5 4L18 13H5" />
    </Icon>
  )
}

export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  )
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Icon>
  )
}

export function AlertIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.5 2.5 20h19Z" />
      <path d="M12 10v4.5M12 17.5v.01" />
    </Icon>
  )
}

export function FlameIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 21a6.5 6.5 0 0 0 6.5-6.5c0-4-3-6-4-10-2.5 2-3.5 4-3.5 6.5-1-1-1.5-2-1.5-3.5-2 1.5-4 4.5-4 7A6.5 6.5 0 0 0 12 21Z" />
    </Icon>
  )
}

export function RouteIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="6" cy="18" r="2.5" />
      <circle cx="18" cy="6" r="2.5" />
      <path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" />
    </Icon>
  )
}

/** What you run. Same line style as the nav icons. */
export function CategoryIcon({ category, ...props }: IconProps & { category: Category }) {
  return <Icon {...props}>{CATEGORY_PATHS[category]}</Icon>
}
const CATEGORY_PATHS: Record<Category, ReactNode> = {
  // A pine and a winding path.
  trail: (
    <>
      <path d="M7 3 3.5 9.5H6L3 15h8L8 9.5h2.5ZM7 15v3" />
      <path d="M13 21c0-3 5-3 5-6s-3-3-2-6" />
    </>
  ),
  // Two peaks, snow, a flag on the summit.
  'ultra-trail': (
    <>
      <path d="M2 20 9 7l4 6 2.5-3.5L22 20Z" />
      <path d="m7.1 10.5 1.2 1.1 1.3-1 1 .9.7-1M15.5 9.5V4L19 5.3l-3.5 1.3" />
    </>
  ),
  // A compass: any direction, any ground.
  universal: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6.5 14 12l-2 5.5-2-5.5Z" />
    </>
  ),
  // A road into the distance, with its middle line.
  asphalt: <path d="M9 3 5 21M15 3l4 18M12 4v2.5M12 10.5v3M12 17.5v3" />,
}

/** The race distance as a share of a marathon: a ring that fills up, starting at the top. */
export function DistanceIcon({ km, ...props }: IconProps & { km: number }) {
  const f = Math.min(1, km / 42.195)
  const a = f * 2 * Math.PI
  const r = 8.5
  const end = `${(12 + r * Math.sin(a)).toFixed(2)} ${(12 - r * Math.cos(a)).toFixed(2)}`
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r={r} opacity="0.25" />
      {f >= 1 ? (
        <circle cx="12" cy="12" r={r} />
      ) : (
        <path d={`M12 ${12 - r}A${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${end}`} />
      )}
      <path d="M12 1.5v4" />
    </Icon>
  )
}
