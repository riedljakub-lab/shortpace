import { createContext, useContext } from 'react'
import type { Saved } from '../data/dataSource'
import type { Profile, Run } from '../domain/types'

export interface RunsContextValue {
  /** Newest first. */
  runs: Run[]
  /** Each gives false (now or later) if it could not be saved. */
  addRuns: (runs: Run[]) => Saved
  deleteRun: (id: string) => Saved
  /** Backup import: replaces everything. */
  replaceAll: (profile: Profile | null, runs: Run[]) => Saved
}

export const RunsContext = createContext<RunsContextValue | null>(null)

export function useRuns(): RunsContextValue {
  const value = useContext(RunsContext)
  if (!value) throw new Error('useRuns must be used inside <RunsProvider>')
  return value
}
