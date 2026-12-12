export type Variant = 'cta' | 'ctaInverse' | 'primary' | 'secondary' | 'ghost'

/** Shared look for buttons and button-like links. */
export const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 rounded-md border font-semibold transition-[background-color,border-color,transform] duration-150 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0'

export const BUTTON_VARIANTS: Record<Variant, string> = {
  /** Deep vermilion: the ONE main action on a screen (Save run, Next, Import…). */
  // Each variant sets its own border colour: two in one class list fight, and the wrong one won.
  cta: 'border-transparent bg-cta text-on-cta font-bold shadow-cta hover:enabled:bg-cta-hover',
  /** The same action in another way, next to a cta: outlined. */
  ctaInverse: 'border-cta bg-paper text-cta font-bold hover:enabled:bg-highlight-soft',
  primary: 'border-transparent bg-accent text-on-accent hover:enabled:bg-accent-hover',
  secondary: 'border-control bg-paper text-ink hover:enabled:bg-accent-soft',
  ghost: 'border-transparent text-accent underline-offset-4 hover:enabled:underline',
}

export const BUTTON_SIZES = {
  md: 'min-h-11 px-5 text-base',
  sm: 'min-h-9 px-3.5 text-sm',
}

export function buttonClass(variant: Variant = 'primary', size: 'md' | 'sm' = 'md') {
  const pad =
    variant === 'ghost'
      ? size === 'sm'
        ? 'min-h-9 px-2 text-sm'
        : 'min-h-11 px-2'
      : BUTTON_SIZES[size]
  return `${BUTTON_BASE} ${pad} ${BUTTON_VARIANTS[variant]}`
}
