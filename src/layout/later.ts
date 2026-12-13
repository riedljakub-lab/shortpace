import { lazy, type ComponentType } from 'react'

/**
 * A page whose code is fetched when first needed. `fetch()` gets it ahead of time, and a page that
 * is already here shows at once, without a "Loading…" blink.
 */
export function later<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  let page: { default: ComponentType } | undefined
  const fetch = () => load().then((m) => (page = { default: m[name] }))
  // React takes an answer given inside `then` straight away.
  const here = () => ({ then: (give: (p: typeof page) => void) => give(page) })
  const Page = lazy(() =>
    page ? (here() as unknown as Promise<{ default: ComponentType }>) : fetch(),
  )
  return Object.assign(Page, { fetch })
}
