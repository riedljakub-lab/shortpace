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
  const [keptBadges, setKept] = useState<ReadonlySet<string>>(() => new Set(source.badges))
  const kept = useRef(keptBadges)
  const keepBadges = useCallback(
    (ids: string[]) => {
      const fresh = [...new Set(ids)].filter((id) => !kept.current.has(id))
      if (!fresh.length) return
      kept.current = new Set([...kept.current, ...fresh])
      setKept(kept.current)
      source.keepBadges(fresh)
    },
    [source],
  )

  const forgetKept = useCallback(() => {
    source.clearKept()
    kept.current = new Set()
    setKept(kept.current)
  }, [source])

  const refresh = useCallback(async () => {
    if (!source.bank) return
    const request = ++latest.current
    const rewards = await source.bank.settle()
    // Unreachable: keep what we show, the next load pays. Overtaken by a newer request: ignore.
    if (!rewards || request !== latest.current) return
    setEvents(rewards.events)
    setWallet(rewards.wallet)
  }, [source])

  // What opening the app earned arrives after the screen. A newer payment wins over this one.
  useEffect(() => {
    let current = true
    const request = ++latest.current
    void source.settled?.then((rewards) => {
      if (!current || !rewards || request !== latest.current) return
      setEvents(rewards.events)
      setWallet(rewards.wallet)
    })
    return () => {
      current = false
    }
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
    () => ({ wallet, saveWallet, events, refresh, keptBadges, keepBadges, forgetKept }),
    [wallet, saveWallet, events, refresh, keptBadges, keepBadges, forgetKept],
  )
  return <WalletContext value={value}>{children}</WalletContext>
}
