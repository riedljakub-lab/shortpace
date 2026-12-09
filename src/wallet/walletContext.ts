import { createContext, useContext } from 'react'
import type { EarningEvent } from '../domain/economy'
import type { Wallet } from '../domain/wallet'

export interface WalletContextValue {
  wallet: Wallet
  /** Returns false if the browser refused to save. */
  saveWallet: (wallet: Wallet) => boolean
  /** Rewards from the ledger, or null when they are calculated (logged out). */
  events: EarningEvent[] | null
  /** Pays new rewards and reads the ledger again. */
  refresh: () => Promise<void>
  /** Badges kept so far. */
  keptBadges: ReadonlySet<string>
  keepBadges: (ids: string[]) => void
  /** "Delete all data" (logged out): forget the kept badges, here and in the browser. */
  forgetKept: () => void
}

export const WalletContext = createContext<WalletContextValue | null>(null)

export function useWallet(): WalletContextValue {
  const value = useContext(WalletContext)
  if (!value) throw new Error('useWallet must be used inside <WalletProvider>')
  return value
}
