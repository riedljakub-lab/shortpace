import type { Profile, Run } from '../domain/types'
import type { Wallet } from '../domain/wallet'

/** The browser answers at once; a server answers later. true = really saved. */
export type Saved = boolean | Promise<boolean>

/** Calls `then` when the save is done. A thrown network error counts as "not saved". */
export function afterSave(saved: Saved, then: (ok: boolean) => void) {
  if (typeof saved === 'boolean') then(saved)
  else void saved.catch(() => false).then(then)
}

/** One person's data, wherever it lives. Screens never know which kind they use. */
export interface DataSource {
  kind: 'browser' | 'account'
  profile: Profile | null
  runs: Run[]
  wallet: Wallet
  lastSeenLevel(): number | null
  setLastSeenLevel(level: number): void
  saveProfile(next: Profile, previous: Profile | null): Saved
  deleteProfile(): void
  /** Safe to retry: the same run id is never stored twice. */
  addRuns(runs: Run[]): Saved
  deleteRun(id: string): Saved
  /** All or nothing in an account. A null profile keeps the account's profile. */
  replaceAll(profile: Profile | null, runs: Run[]): Saved
  saveWallet(wallet: Wallet): boolean
}
