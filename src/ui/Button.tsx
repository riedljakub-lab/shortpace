import type { ButtonHTMLAttributes } from 'react'

type Variant = 'cta' | 'primary' | 'secondary' | 'ghost'

const VARIANTS: Record<Variant, string> = {
  /** Red: the ONE main action on a screen (Save run, Next, Import…). */
  cta: 'bg-cta text-on-cta font-bold hover:bg-cta-hover',
  primary: 'bg-accent text-on-accent hover:bg-accent-hover',
  secondary: 'border border-control text-ink hover:bg-surface',
  ghost: 'text-accent underline-offset-4 hover:underline',
}

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 font-semibold ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}
