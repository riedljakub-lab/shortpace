import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useData } from '../data/dataContext'
import type { Wallet } from '../domain/wallet'
import { useRuns } from '../runs/runsContext'
import { WalletContext } from './walletContext'

/** Shares purchases, the shorts you're wearing and (in an account) your paid rewards. */
export function WalletProvider({ children }: { children: ReactNode }) {
  const { source } = useData()
  const { runs } = useRuns()
  const [wallet, setWallet] = useState<Wallet>(source.wallet)
  const [events, setEvents] = useState(source.events)
  const latest = useRef(0)

  const refresh = useCallback(async () => {
    if (!source.bank) return
    const request = ++latest.current
    const rewards = await source.bank.settle()
    // Unreachable: keep what we show, the next load pays. Overtaken by a newer request: ignore.
    if (!rewards || request !== latest.current) return
    setEvents(rewards.events)
    setWallet(rewards.wallet)
  }, [source])

  // New, imported or deleted runs: let the server pay what they earned.
  const settledRuns = useRef(runs)
  useEffect(() => {
    if (settledRuns.current === runs) return
    settledRuns.current = runs
    void refresh()
  }, [runs, refresh])

  const saveWallet = useCallback(
    (next: Wallet) => {
      setWallet(next)
      return source.saveWallet(next)
    },
    [source],
  )

  const value = useMemo(
    () => ({ wallet, saveWallet, events, refresh }),
    [wallet, saveWallet, events, refresh],
  )
  return <WalletContext value={value}>{children}</WalletContext>
}
