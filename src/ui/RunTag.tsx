// The session label: icon, name and an effort meter (1–4 bars, how hard it is), all on one
// 16px centre line. The same tag in the log, the plan, the run list and the coach's editor.
// Rest and strength aren't runs: a quiet grey tag, no meter.
import type { ComponentType, SVGProps } from 'react'
import { SESSION_LABELS, type LabelId } from '../config/runTypes'
import {
  BoltIcon,
  FlagIcon,
  HeartPulseIcon,
  MountainIcon,
  RepeatIcon,
  RoadIcon,
  WhistleIcon,
} from './icons'

export type TagId = LabelId | 'strength' | 'rest'

const ICONS: Record<LabelId, ComponentType<SVGProps<SVGSVGElement>>> = {
  zone2: HeartPulseIcon,
  long: RoadIcon,
  intervals: RepeatIcon,
  hills: MountainIcon,
  sprints: BoltIcon,
  race: FlagIcon,
}

/** How hard each one is, out of 4. */
const EFFORT: Record<LabelId, number> = {
  zone2: 1,
  long: 2,
  intervals: 3,
  hills: 3,
  sprints: 4,
  race: 4,
}

const NAMES = Object.fromEntries([
  ...SESSION_LABELS.map((l) => [l.id, l.name]),
  ['strength', 'Strength'],
  ['rest', 'Rest'],
]) as Record<TagId, string>

const isRun = (id: TagId): id is LabelId => id !== 'strength' && id !== 'rest'

/** Just the icon, for tight places like a month grid. Nothing for rest. */
export function TagIcon({
  id,
  size = 16,
  className,
}: {
  id: TagId
  size?: number | string
  className?: string
}) {
  const Icon = isRun(id) ? ICONS[id] : null
  if (id === 'rest') return null
  return Icon ? (
    <Icon width={size} height={size} aria-hidden="true" className={className} />
  ) : (
    <span aria-hidden="true" className="text-xs leading-4 font-bold">
      S
    </span>
  )
}

function Meter({ level, on }: { level: number; on: boolean }) {
  return (
    <span aria-hidden="true" className="flex h-4 shrink-0 items-end gap-0.5">
      {[1, 2, 3, 4].map((n) => (
        <span
          key={n}
          style={{ height: `${n * 25}%` }}
          className={`w-[3px] rounded-full ${
            n <= level ? 'bg-highlight' : on ? 'bg-on-accent/25' : 'bg-highlight/25'
          }`}
        />
      ))}
    </span>
  )
}

/** `stacked`: on a phone the name goes under the icon and meter. */
function Face({
  id,
  on = false,
  stacked = false,
  meter = true,
}: {
  id: TagId
  on?: boolean
  stacked?: boolean
  meter?: boolean
}) {
  const Icon = isRun(id) ? ICONS[id] : null
  return (
    <>
      {Icon ? (
        <Icon
          width={16}
          height={16}
          aria-hidden="true"
          className={`shrink-0 ${on ? 'text-highlight' : 'text-danger'}`}
        />
      ) : null}
      <span
        className={`leading-4 ${stacked ? 'max-sm:order-last max-sm:w-full max-sm:text-center' : ''}`}
      >
        {NAMES[id]}
      </span>
      {meter && isRun(id) ? <Meter level={EFFORT[id]} on={on} /> : null}
    </>
  )
}

const PILL = 'inline-flex items-center gap-2 border-[1.5px] font-semibold whitespace-nowrap'

/** The whistle that marks a session the coach set. */
export function CoachMark({
  label = 'From your coach',
  className = 'bg-accent text-on-accent',
}: {
  label?: string
  className?: string
}) {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`flex size-9 shrink-0 items-center justify-center rounded-full ${className}`}
    >
      <WhistleIcon width={20} height={20} />
    </span>
  )
}

export function RunTag({ id, className = '' }: { id: TagId; className?: string }) {
  return (
    <span
      className={`${PILL} h-6 rounded-lg px-2 text-xs ${
        isRun(id) ? 'border-highlight/60 bg-paper text-ink' : 'border-line text-muted'
      } ${className}`}
    >
      <Face id={id} />
    </span>
  )
}

/** Tags to choose one from. Native radios underneath; the chosen one is filled. */
export function RunTagPicker<T extends TagId>({
  label,
  name,
  options,
  value,
  onChange,
  meter = true,
}: {
  label: string
  name: string
  options: readonly T[]
  value: T
  onChange: (id: T) => void
  /** false where the effort is asked right below. */
  meter?: boolean
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2 max-sm:grid max-sm:grid-cols-3">
        {options.map((id) => (
          <label
            key={id}
            className={`${PILL} h-11 cursor-pointer rounded-xl px-3.5 text-sm transition-colors max-sm:justify-center ${
              meter
                ? 'max-sm:h-14 max-sm:flex-wrap max-sm:content-center max-sm:gap-y-1 max-sm:px-1'
                : 'max-sm:gap-1.5 max-sm:px-0 max-sm:text-[13px]'
            } has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-highlight ${
              id === value
                ? 'border-accent bg-accent text-on-accent'
                : `bg-paper text-ink hover:bg-highlight-soft ${isRun(id) ? 'border-highlight/60' : 'border-line'}`
            }`}
          >
            <input
              type="radio"
              name={name}
              value={id}
              checked={id === value}
              onChange={() => onChange(id)}
              className="sr-only"
            />
            <Face id={id} on={id === value} stacked={meter} meter={meter} />
          </label>
        ))}
      </div>
    </fieldset>
  )
}
