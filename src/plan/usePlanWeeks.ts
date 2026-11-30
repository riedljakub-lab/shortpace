import { useEffect, useState } from 'react'
import { useData } from '../data/dataContext'

/** Stored weeks, read again when you open the screen or come back to the tab: a coach may have edited. */
export function usePlanWeeks() {
  const { source } = useData()
  const [weeks, setWeeks] = useState(source.weeks)
  useEffect(() => {
    let current = true
    const refresh = () => {
      if (document.visibilityState === 'hidden') return
      // Unreachable: keep what we have.
      void source.bank?.loadWeeks().then((next) => {
        if (current && next) setWeeks(next)
      })
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      current = false
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [source])
  return weeks
}
