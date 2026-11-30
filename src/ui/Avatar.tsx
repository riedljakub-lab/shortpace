import { useId } from 'react'
import {
  colorOf,
  describeLook,
  HAIR_COLORS,
  SHIRT_COLORS,
  SHOE_COLORS,
  SKINS,
  type Look,
} from '../config/look'
import type { ShortsPattern } from '../config/cosmetics'

/*
 * Cartoon runner drawn in SVG. Everything comes from config/look.ts.
 * Only the shorts are dynamic: `inseamCm` sets their length (M7 maps level → inseam),
 * `cargoPocket` adds the pocket (level 1 and the "regress" state).
 * Fixed illustration colors sit on their own light backdrop.
 */

const OUTLINE = '#0f372b'
const BACKDROP = '#f7f2ea'
type HairStyle = Look['hair']

const SHOULDER: Record<Look['body'], number> = { female: 22, male: 25 }
const HIP: Record<Look['body'], number> = { female: 18, male: 19 }
/** The gym class is a bit wider. */
const GYM_EXTRA = 3

/** Pixels of shorts leg per cm of inseam (30 cm ≈ just above the knee). */
const PX_PER_CM = 1.3

function HairBack({ style, color }: { style: HairStyle; color: string }) {
  if (style === 'long') {
    return <path d="M41 38C39 20 52 16 60 16s21 6 19 22l3 32c-8 4-36 4-44 0Z" fill={color} />
  }
  if (style === 'ponytail') {
    return <path d="M74 30c12 2 14 22 8 34-2-8-6-18-8-26Z" fill={color} />
  }
  return null
}

function HairFront({ style, color }: { style: HairStyle; color: string }) {
  switch (style) {
    case 'bald':
      return null
    case 'buzz':
      return <path d="M43 36c1-11 9-15 17-15s16 4 17 15c-6-6-11-8-17-8s-11 2-17 8Z" fill={color} />
    case 'curly':
      return (
        <g fill={color}>
          <circle cx="45" cy="31" r="7" />
          <circle cx="53" cy="24" r="8" />
          <circle cx="63" cy="23" r="8" />
          <circle cx="72" cy="28" r="7" />
          <circle cx="77" cy="37" r="5" />
          <circle cx="43" cy="39" r="5" />
        </g>
      )
    case 'bun':
      return (
        <g fill={color}>
          <circle cx="60" cy="17" r="8" />
          <path d="M42 40c-2-18 10-22 20-21 12 1 18 9 16 21-4-8-10-11-18-11s-14 4-18 11Z" />
        </g>
      )
    case 'long':
      return (
        <path
          d="M42 40c0-14 8-20 18-20s18 6 18 20c-6-10-12-12-20-10-6 1-12 5-16 10Z"
          fill={color}
        />
      )
    case 'short':
    case 'ponytail':
      return (
        <path
          d="M42 40c-2-18 10-22 20-21 12 1 18 9 16 21-4-8-10-11-18-11s-14 4-18 11Z"
          fill={color}
        />
      )
  }
}

/** Thick limb with an outline: a dark wide line under a colored narrower one. */
function Limb({ d, color, width }: { d: string; color: string; width: number }) {
  return (
    <>
      <path d={d} stroke={OUTLINE} strokeWidth={width + 4} strokeLinecap="round" />
      <path d={d} stroke={color} strokeWidth={width} strokeLinecap="round" />
    </>
  )
}

function Shoe({ x, type, color }: { x: number; type: Look['shoeType']; color: string }) {
  return (
    <g stroke={OUTLINE} strokeWidth="2">
      <rect x={x} y="195" width="19" height="9" rx="4.5" fill={color} />
      {type === 'all-terrain' ? <path d={`M${x + 1} 205.5 h17`} strokeWidth="4" /> : null}
      {type === 'hill' ? (
        <path d={`M${x + 3} 205 v4 M${x + 9.5} 205 v4 M${x + 16} 205 v4`} strokeWidth="3" />
      ) : null}
    </g>
  )
}

function FacialHair({ style, color }: { style: Look['facialHair']; color: string }) {
  if (style === 'beard') {
    return (
      <path
        d="M43 44c1 12 8 17 17 17s16-5 17-17c-4 3-7 2-10 2-4-2-10-2-14 0-3 0-6 1-10-2Z"
        fill={color}
      />
    )
  }
  if (style === 'stubble') {
    return <path d="M45 47c3 8 8 10 15 10s12-2 15-10c-3 4-27 4-30 0Z" fill={color} opacity="0.35" />
  }
  if (style === 'moustache') {
    return <path d="M52 47q4-4 8-1 4-3 8 1-4 1-8 0-4 1-8 0Z" fill={color} />
  }
  return null
}

/** Vest, bib, patches or wristbands: what the class wears on the body. */
function ClassOnBody({ look, sh }: { look: Look; sh: number }) {
  switch (look.runnerClass) {
    case 'trail-runner':
      return (
        <g stroke={OUTLINE} strokeWidth="5" strokeLinecap="round">
          <path d="M51 71v36M69 71v36M51 92h18" />
        </g>
      )
    case 'marathon':
      return (
        <g stroke={OUTLINE} strokeWidth="1.5">
          <rect x="48" y="90" width="24" height="18" fill="#ffffff" />
          <path d="M52 99h16M52 103h16" />
          <path d="M48 94h24" stroke="#e8392b" strokeWidth="2" />
        </g>
      )
    case 'old-shirt':
      return (
        <g stroke={OUTLINE} strokeWidth="1.5">
          <rect x="63" y="104" width="11" height="10" fill="#d8c9a8" strokeDasharray="2 2" />
          <path d="M47 88l5 5m0-5l-5 5" />
          <path d="M50 118l4 5 3-5" />
        </g>
      )
    case 'gym':
      return (
        <g stroke="#e8392b" strokeWidth="9">
          <path d={`M${60 - sh - 3} 114 l-0.6 5`} />
          <path d={`M${60 + sh + 3} 114 l0.6 5`} />
        </g>
      )
    case 'street':
      return null
  }
}

/** Cap, headphones or headband. */
function ClassOnHead({ look }: { look: Look }) {
  switch (look.runnerClass) {
    case 'trail-runner':
      return (
        <g fill="#2f6b4f" stroke={OUTLINE} strokeWidth="2">
          <path d="M42 33c0-13 9-18 18-18s18 5 18 18Z" />
          <path d="M60 33h27c0-4-5-6-11-6Z" />
        </g>
      )
    case 'street':
      return (
        <g stroke={OUTLINE}>
          <path d="M41 41c-2-30 40-30 38 0" strokeWidth="3.5" />
          <rect x="37" y="36" width="8" height="13" rx="4" fill="#e8392b" strokeWidth="2" />
          <rect x="75" y="36" width="8" height="13" rx="4" fill="#e8392b" strokeWidth="2" />
        </g>
      )
    case 'gym':
      return <path d="M42.5 34q17.5-5 35 0" stroke="#e8392b" strokeWidth="5" />
    default:
      return null
  }
}

export interface AvatarProps {
  look: Look
  /** Shorts inseam in cm. Default 30 = level 1 cargo shorts. */
  inseamCm?: number
  shortsColor?: string
  /** Cosmetic from the shop: plain, side racing stripe, or checkered. */
  shortsPattern?: ShortsPattern
  /** Defaults to on for long (cargo-length) shorts. Also shown while regressing. */
  cargoPocket?: boolean
  /** Side split at the hem (split shorts and shorter). */
  split?: boolean
  className?: string
  /** Set when a visible text label already describes the avatar. */
  decorative?: boolean
}

export function Avatar({
  look,
  inseamCm = 30,
  shortsColor = '#334155',
  shortsPattern = 'plain',
  cargoPocket,
  split = false,
  className,
  decorative = false,
}: AvatarProps) {
  const skin = colorOf(SKINS, look.skin)
  const hair = colorOf(HAIR_COLORS, look.hairColor)
  const shirt = colorOf(SHIRT_COLORS, look.shirtColor)
  const shoe = colorOf(SHOE_COLORS, look.shoeColor)
  const patternId = `checks-${useId().replace(/:/g, '')}`
  const sh = SHOULDER[look.body] + (look.runnerClass === 'gym' ? GYM_EXTRA : 0)
  const hip = HIP[look.body]
  const crotch = 136
  const hem = crotch + Math.max(1, inseamCm) * PX_PER_CM
  const showPocket = cargoPocket ?? inseamCm >= 25
  // The pocket shrinks to fit, so it can appear on short shorts too (regress).
  const pocketHeight = Math.min(11, hem - 132.5)
  const outerLeft = 60 - hip - 3
  const outerRight = 60 + hip + 3

  return (
    <svg
      viewBox="0 0 120 220"
      className={className}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : describeLook(look)}
      aria-hidden={decorative ? true : undefined}
      focusable="false"
      fill="none"
      strokeLinejoin="round"
    >
      <circle cx="60" cy="120" r="56" fill={BACKDROP} />

      <HairBack style={look.hair} color={hair} />

      {/* legs + shoes */}
      <rect
        x={60 - hip + 3}
        y="128"
        width="12"
        height="70"
        fill={skin}
        stroke={OUTLINE}
        strokeWidth="2"
      />
      <rect
        x={60 + hip - 15}
        y="128"
        width="12"
        height="70"
        fill={skin}
        stroke={OUTLINE}
        strokeWidth="2"
      />
      <Shoe x={60 - hip - 1} type={look.shoeType} color={shoe} />
      <Shoe x={60 + hip - 18} type={look.shoeType} color={shoe} />

      {/* arms (behind the shirt) */}
      <Limb d={`M${60 - sh + 4} 78 L${60 - sh - 4} 126`} color={skin} width={9} />
      <Limb d={`M${60 + sh - 4} 78 L${60 + sh + 4} 126`} color={skin} width={9} />

      {/* shirt + sleeves */}
      <path
        d={`M${60 - sh} 74 Q60 64 ${60 + sh} 74 L${60 + hip + 1} 130 L${60 - hip - 1} 130 Z`}
        fill={shirt}
        stroke={OUTLINE}
        strokeWidth="2"
      />
      <Limb d={`M${60 - sh + 4} 77 L${60 - sh + 1} 90`} color={shirt} width={11} />
      <Limb d={`M${60 + sh - 4} 77 L${60 + sh - 1} 90`} color={shirt} width={11} />

      <ClassOnBody look={look} sh={sh} />

      {/* SHORTS: the only part that changes with level (length) or the shop (color/pattern) */}
      {shortsPattern === 'checks' ? (
        <defs>
          <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" fill="#f8fafc" />
            <rect width="3" height="3" fill={shortsColor} />
            <rect x="3" y="3" width="3" height="3" fill={shortsColor} />
          </pattern>
        </defs>
      ) : null}
      <path
        d={`M${60 - hip - 1} 124 H${60 + hip + 1} L${60 + hip + 3} ${hem} H61.5 L60 ${crotch} L58.5 ${hem} H${60 - hip - 3} Z`}
        fill={shortsPattern === 'checks' ? `url(#${patternId})` : shortsColor}
        stroke={OUTLINE}
        strokeWidth="2"
      />
      {shortsPattern === 'stripe' ? (
        <g stroke="#f8fafc" strokeWidth="2.5" strokeLinecap="round">
          <path d={`M${60 - hip + 0.5} 130 L${60 - hip - 0.5} ${hem - 1}`} />
          <path d={`M${60 + hip - 0.5} 130 L${60 + hip + 0.5} ${hem - 1}`} />
        </g>
      ) : null}
      <path d={`M${60 - hip - 1} 128.5 H${60 + hip + 1}`} stroke={OUTLINE} strokeWidth="1.5" />
      {showPocket && pocketHeight >= 4 ? (
        <g stroke={OUTLINE} strokeWidth="1.5">
          <rect
            x={60 - hip - 1}
            y={hem - 2 - pocketHeight}
            width="9"
            height={pocketHeight}
            rx="1.5"
          />
          <path d={`M${60 - hip - 1} ${hem - 2 - pocketHeight * 0.65} h9`} />
        </g>
      ) : null}
      {split ? (
        // Little V-shaped side splits at the outer hem.
        <g fill={skin} stroke={OUTLINE} strokeWidth="1.2" strokeLinejoin="round">
          <path
            d={`M${outerLeft} ${hem} L${outerLeft + 3.5} ${hem} L${outerLeft + 1.2} ${hem - 4} Z`}
          />
          <path
            d={`M${outerRight} ${hem} L${outerRight - 3.5} ${hem} L${outerRight - 1.2} ${hem - 4} Z`}
          />
        </g>
      ) : null}

      {/* neck + head + face */}
      <rect x="54" y="54" width="12" height="14" fill={skin} stroke={OUTLINE} strokeWidth="2" />
      <circle cx="60" cy="40" r="18" fill={skin} stroke={OUTLINE} strokeWidth="2" />
      <HairFront style={look.hair} color={hair} />
      <FacialHair style={look.facialHair} color={hair} />
      <ClassOnHead look={look} />
      <circle cx="53" cy="42" r="2" fill={OUTLINE} />
      <circle cx="67" cy="42" r="2" fill={OUTLINE} />
      <path
        d="M53 50q7 5 14 0"
        stroke={look.facialHair === 'beard' ? BACKDROP : OUTLINE}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}
