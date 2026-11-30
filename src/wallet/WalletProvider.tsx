import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { Wallet } from '../domain/wallet'
import { useData } from '../data/dataContext'
import { WalletContext } from './walletContext'

/** Loads the wallet (purchases + shorts you're wearing) once and shares it. */
export function WalletProvider({ children }: { children: ReactNode }) {
  const { source } = useData()
  const [wallet, setWallet] = useState<Wallet>(source.wallet)

  const saveWallet = useCallback(
    (next: Wallet) => {
      setWallet(next)
      return source.saveWallet(next)
    },
    [source],
  )

  const value = useMemo(() => ({ wallet, saveWallet }), [wallet, saveWallet])
  return <WalletContext value={value}>{children}</WalletContext>
}
