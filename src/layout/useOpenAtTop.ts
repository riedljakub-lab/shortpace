import { useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router'

/**
 * A page you go to opens at its top; the browser would keep the old page's scroll position.
 * Back, Forward and a reload ('POP') are left alone: there the browser returns to where you were.
 * Only another page counts, not a change in the address like the dashboard's ?range=.
 * Before painting, and before the new page puts the cursor in a field further down.
 */
export function useOpenAtTop() {
  const { pathname } = useLocation()
  const how = useNavigationType()
  useLayoutEffect(() => {
    if (how !== 'POP') window.scrollTo(0, 0)
    // Only `pathname`: the same page reached in another way is still the same page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])
}
