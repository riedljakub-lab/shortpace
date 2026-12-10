import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { LEGAL } from '../../config/legal'

/** Shared frame for the privacy notice and the terms: one column, plain headings. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="mx-auto flex max-w-2xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        <p className="text-muted">Last updated {LEGAL.updated}.</p>
      </header>
      {children}
      <p className="text-muted">
        <Link to="/privacy" className="font-semibold text-accent underline">
          Privacy notice
        </Link>
        {' · '}
        <Link to="/terms" className="font-semibold text-accent underline">
          Terms
        </Link>
      </p>
    </article>
  )
}

export function Section({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-xl font-bold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  )
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="flex list-disc flex-col gap-1.5 pl-6">{children}</ul>
}
