import type { RunnerId } from '../config/runners'
import type { DistanceClassId } from '../config/distances'
import type { ChatDesk } from './chatDesk'
import type { InviteDesk } from './inviteDesk'
import type { CoachDesk } from './coachDesk'
import type { EarningEvent } from '../domain/economy'
import type { WeekPlan } from '../domain/plan'
import type { Profile, Run } from '../domain/types'
import type { Wallet } from '../domain/wallet'

/** The browser answers at once; a server answers later. true = really saved. */
export type Saved = boolean | Promise<boolean>

/** Calls `then` when the save is done. A thrown network error counts as "not saved". */
export function afterSave(saved: Saved, then: (ok: boolean) => void) {
  if (typeof saved === 'boolean') then(saved)
  else void saved.catch(() => false).then(then)
}

export interface Rewards {
  events: EarningEvent[]
  wallet: Wallet
}

export type ProfileSaved = 'saved' | 'nickname-taken' | 'has-trainees' | 'failed'

/** What only the server may do, because it decides prices and rewards. */
export interface Bank {
  /** Pays what was earned since last time, then reads the ledger. null = couldn't reach it. */
  settle(): Promise<Rewards | null>
  /** Buys a runner and puts it on. */
  buyRunner(id: RunnerId): Promise<boolean>
  wearRunner(id: RunnerId): Promise<boolean>
  /** Reads the plan again: a coach may have changed it. null = couldn't reach it. */
  loadWeeks(): Promise<WeekPlan[] | null>
  switchDistance(to: DistanceClassId): Promise<boolean>
  /** Account, avatar and profile together, or nothing. */
  updateProfile(changes: object): Promise<ProfileSaved>
  /** Everything held about this person, as one JSON-able object. null = couldn't reach it. */
  exportAll(): Promise<object | null>
}

/** One person's data, wherever it lives. Screens never know which kind they use. */
export interface DataSource {
  kind: 'browser' | 'account'
  profile: Profile | null
  runs: Run[]
  wallet: Wallet
  /** Stored weeks from this one on. Empty when logged out. */
  weeks: WeekPlan[]
  /** Messages. null = logged out. */
  chat: ChatDesk | null
  /** Invitations and ending, for both sides. null = logged out. */
  invites: InviteDesk | null
  /** Coach functions. null = logged out. */
  coach: CoachDesk | null
  /** Paid rewards. null = calculated from the runs (logged out). */
  events: EarningEvent[] | null
  bank: Bank | null
  /** Rewards still being paid when the screen opened. null = couldn't reach the server. */
  settled?: Promise<Rewards | null>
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
  /** Badges kept from before. */
  badges: string[]
  /** Best effort: a badge that wasn't kept is simply kept next time. */
  keepBadges(ids: string[]): void
  /** "Delete all data" in this browser: forget the kept badges and the last celebrated level. */
  clearKept(): void
}
