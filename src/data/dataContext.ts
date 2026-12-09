import { createContext, useContext } from 'react'
import type { DataSource } from './dataSource'

export interface DataContextValue {
  source: DataSource
  /** Load everything again (after a backup import). */
  reload: () => void
}
export const DataContext = createContext<DataContextValue | null>(null)

export function useData(): DataContextValue {
  const value = useContext(DataContext)
  if (!value) throw new Error('useData must be used inside <DataGate>')
  return value
}
