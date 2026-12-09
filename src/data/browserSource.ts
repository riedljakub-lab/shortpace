import { sortRunsNewestFirst } from '../storage/runSchema'
import { badgeStore, preferences, profiles, runLog, walletStore } from '../storage/storage'
import type { DataSource } from './dataSource'

/** Logged out: everything lives in this browser, as in v1. */
export function browserSource(): DataSource {
  let runs = runLog.listRuns()
  const keep = (next: typeof runs) => {
    runs = sortRunsNewestFirst(next)
    return runLog.saveRuns(runs)
  }
  return {
    kind: 'browser',
    profile: profiles.getProfile(),
    runs,
    wallet: walletStore.getWallet(),
    weeks: [],
    coach: null,
    invites: null,
    chat: null,
    events: null,
    bank: null,
    lastSeenLevel: () => preferences.getLastSeenLevel(),
    setLastSeenLevel: (level) => preferences.setLastSeenLevel(level),
    saveProfile: (next) => profiles.saveProfile(next),
    deleteProfile: () => profiles.deleteProfile(),
    addRuns: (added) => {
      const ids = new Set(added.map((r) => r.id))
      return keep([...added, ...runs.filter((r) => !ids.has(r.id))])
    },
    deleteRun: (id) => keep(runs.filter((r) => r.id !== id)),
    replaceAll: (profile, next) => {
      const savedRuns = keep(next)
      if (!profile) profiles.deleteProfile()
      return (profile ? profiles.saveProfile(profile) : true) && savedRuns
    },
    saveWallet: (wallet) => walletStore.saveWallet(wallet),
    badges: badgeStore.list(),
    keepBadges: (ids) => badgeStore.keep(ids),
    clearKept: () => {
      badgeStore.clear()
      preferences.clearLastSeenLevel()
    },
  }
}
