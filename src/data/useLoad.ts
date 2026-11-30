import { useCallback, useEffect, useState } from 'react'

type State<T> = { key: string; data?: T; failed?: boolean }

/** Loads when `key` changes or on reload(). A late answer for another key is dropped. */
export function useLoad<T>(key: string, load: () => Promise<T>) {
  const [state, setState] = useState<State<T>>({ key })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let current = true
    load()
      .then((data) => current && setState({ key, data }))
      .catch(() => current && setState({ key, failed: true }))
    return () => {
      current = false
    }
    // `load` is a new function on every render; `key` says when it really changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])
  const reload = useCallback(() => setAttempt((a) => a + 1), [])
  const mine = state.key === key ? state : { key }
  return { data: mine.data, failed: Boolean(mine.failed), reload }
}
