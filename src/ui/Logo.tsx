import type { ReactNode, SVGProps } from 'react'
import slogan from '../assets/shortpace-slogan.svg'

/*
 * The ShortPace mark "Unravel": solid shorts whose hem comes apart into three threads,
 * each shorter and thinner than the one above. The faster you get, the shorter the shorts.
 * Uses currentColor: vermilion on a hero tile or on canvas, bottle green where vermilion
 * is already used nearby. public/favicon.svg is the same drawing on a hero tile.
 */
export function LogoMark({ title, ...props }: SVGProps<SVGSVGElement> & { title?: string }) {
  return (
    <svg
      viewBox="10 10 28 28"
      fill="currentColor"
      stroke="currentColor"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
      {...props}
    >
      {title ? <title>{title}</title> : null}
      <path
        strokeWidth="2"
        strokeLinejoin="round"
        d="M13.5 12H34.5L34.63 13.3H13.37ZM12.99 17.1H35.01L36 27H25.6L24 19.5L22.4 27H12Z"
      />
      <g fill="none" strokeLinecap="round">
        <path strokeWidth="2.2" d="M12.78 30.4h8.84M26.38 30.4h8.84" />
        <path strokeWidth="1.6" d="M14.21 33.4h5.98M27.81 33.4h5.98" />
        <path strokeWidth="1" d="M15.64 36.4h3.12M29.24 36.4h3.12" />
      </g>
    </svg>
  )
}

/** The mark in a green tile, as in the app bar and the app icon. */
export function LogoTile({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-md bg-hero text-highlight ${
        size === 'lg' ? 'size-16' : 'size-10'
      }`}
    >
      <LogoMark className={size === 'lg' ? 'size-10' : 'size-6.5'} />
    </span>
  )
}

/** Tile + "ShortPace" in the display face. `sub` is a small line under the name. */
export function Logo({ sub, compact = false }: { sub?: ReactNode; compact?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5 text-ink">
      <LogoTile />
      {/* compact: only the tile on phones, where the bar needs the room. */}
      <span className={`min-w-0 ${compact ? 'max-sm:sr-only' : 'max-[359px]:sr-only'}`}>
        <span className="block font-display text-xl leading-6 font-extrabold tracking-tight">
          ShortPace
        </span>
        {sub ? <span className="block truncate text-xs text-muted">{sub}</span> : null}
      </span>
    </span>
  )
}

/**
 * The secondary logo from the design system: the slogan in three lines over the mark's three
 * shrinking threads. For sign-in and covers, never beside the icon or on working screens.
 */
export function Slogan() {
  return (
    <img
      src={slogan}
      alt="The shorter the shorts, the faster the pace."
      width={242}
      height={100}
      className="max-w-full"
    />
  )
}
