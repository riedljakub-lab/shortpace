import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useData } from '../data/dataContext'
import { afterSave, type Saved } from '../data/dataSource'
import type { Profile, Run } from '../domain/types'
import { sortRunsNewestFirst } from '../storage/runSchema'
import { RunsContext } from './runsContext'

/** Shares the runs with every screen. */
export function RunsProvider({ children }: { children: ReactNode }) {
  const { source } = useData()
  const [runs, setRuns] = useState<Run[]>(source.runs)

  /** Show a change once saved. (A browser shows it anyway, with a warning.) */
  const apply = useCallback(
    (saved: Saved, change: (current: Run[]) => Run[]) => {
      afterSave(saved, (ok) => {
        // Uses the newest list, so two saves in flight can't undo each other.
        if (ok || source.kind === 'browser') setRuns((r) => sortRunsNewestFirst(change(r)))
      })
      return saved
    },
    [source],
  )

  const addRuns = useCallback(
    (added: Run[]) => {
      const ids = new Set(added.map((r) => r.id))
      return apply(source.addRuns(added), (r) => [...added, ...r.filter((x) => !ids.has(x.id))])
    },
    [apply, source],
  )
  const deleteRun = useCallback(
    (id: string) => apply(source.deleteRun(id), (r) => r.filter((x) => x.id !== id)),
    [apply, source],
  )
  const replaceAll = useCallback(
    (profile: Profile | null, next: Run[]) => apply(source.replaceAll(profile, next), () => next),
    [apply, source],
  )

  const value = useMemo(
    () => ({ runs, addRuns, deleteRun, replaceAll }),
    [runs, addRuns, deleteRun, replaceAll],
  )
  return <RunsContext value={value}>{children}</RunsContext>
}
