import { describe, expect, it } from 'vitest'
import { createWalletRepository, WALLET_KEY, type KeyValueStore } from '../storage/storage'
import {
  buyRunner,
  canBuyRunner,
  canSwitchClass,
  coinBalance,
  EMPTY_WALLET,
  ownsRunner,
  recordClassSwitch,
} from './wallet'

describe('wallet', () => {
  it('balance = earned − spent', () => {
    const w = buyRunner(EMPTY_WALLET, 'sprinter', '2026-11-21', 'p1') // 150
    expect(coinBalance(200, w)).toBe(50)
  })

  it('owns the free runners and whatever was bought', () => {
    expect(ownsRunner(EMPTY_WALLET, 'marathon')).toBe(true)
    expect(ownsRunner(EMPTY_WALLET, 'costume')).toBe(false)
    const w = buyRunner(EMPTY_WALLET, 'costume', '2026-11-21', 'p1')
    expect(ownsRunner(w, 'costume')).toBe(true)
    expect(w.purchases[0]).toMatchObject({ kind: 'runner', itemId: 'costume', cost: 300 })
  })

  it('explains why you can’t buy', () => {
    expect(canBuyRunner(EMPTY_WALLET, 'sprinter', 149)).toEqual({
      ok: false,
      message: 'You need 1 more coins. Keep running.',
    })
    const w = buyRunner(EMPTY_WALLET, 'sprinter', '2026-11-21', 'p1')
    expect(canBuyRunner(w, 'sprinter', 500)).toMatchObject({
      ok: false,
      message: 'You already have this runner.',
    })
    expect(canBuyRunner(EMPTY_WALLET, 'marathon', 0)).toMatchObject({ ok: false })
    expect(canBuyRunner(EMPTY_WALLET, 'sprinter', 150)).toEqual({ ok: true })
  })
})

describe('switching distance', () => {
  const profile = { classChosenOn: '2026-11-01', distanceClass: '10k' as const }

  it('is impossible during the 30-day lock, whatever your coins', () => {
    const check = canSwitchClass(profile, 'half', '2026-11-21', 9999)
    expect(check.ok).toBe(false)
    if (!check.ok)
      expect(check.message).toBe(
        'Your first 30 days stay on the 10K. 10 more days to go. Coins can’t skip this.',
      )
  })

  it('costs 100 coins after the lock', () => {
    expect(canSwitchClass(profile, 'half', '2026-12-01', 99)).toMatchObject({ ok: false })
    expect(canSwitchClass(profile, 'half', '2026-12-01', 100)).toEqual({ ok: true })
    expect(canSwitchClass(profile, '10k', '2026-12-01', 500)).toMatchObject({ ok: false })
  })

  it('records the switch as a purchase', () => {
    const w = recordClassSwitch(EMPTY_WALLET, '10k', 'half', '2026-12-01', 's1')
    expect(coinBalance(150, w)).toBe(50)
    expect(w.purchases[0]).toMatchObject({ kind: 'class-switch', from: '10k', to: 'half' })
  })
})

describe('wallet storage', () => {
  function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
    const data = new Map(Object.entries(initial))
    return {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: (k) => void data.delete(k),
    }
  }

  it('round-trips and starts empty', () => {
    const repo = createWalletRepository(memoryStore())
    expect(repo.getWallet()).toEqual(EMPTY_WALLET)
    const w = recordClassSwitch(
      buyRunner(EMPTY_WALLET, 'retro', '2026-11-21', 'p1'),
      '5k',
      '10k',
      '2026-12-25',
      's1',
    )
    expect(repo.saveWallet(w)).toBe(true)
    expect(repo.getWallet()).toEqual(w)
  })

  it('drops damaged purchases and unknown items instead of crashing', () => {
    const raw = JSON.stringify({
      version: 1,
      wallet: {
        purchases: [
          { id: 'ok', date: '2026-11-21', kind: 'runner', itemId: 'retro', cost: 150 },
          { id: 'x', date: '2026-11-21', kind: 'runner', itemId: 'gold-plated', cost: 1 },
          { id: 'y', date: 'yesterday', kind: 'runner', itemId: 'winter', cost: 150 },
        ],
      },
    })
    const w = createWalletRepository(memoryStore({ [WALLET_KEY]: raw })).getWallet()
    expect(w.purchases.map((p) => p.id)).toEqual(['ok'])
  })

  it('pays back shorts bought before pixel runners: their purchases are dropped', () => {
    const raw = JSON.stringify({
      version: 1,
      wallet: {
        purchases: [
          { id: 's', date: '2026-11-21', kind: 'shorts', itemId: 'cobalt', cost: 40 },
          { id: 'c', date: '2026-11-22', kind: 'class-switch', from: '5k', to: '10k', cost: 100 },
        ],
        equippedShorts: 'cobalt',
      },
    })
    const w = createWalletRepository(memoryStore({ [WALLET_KEY]: raw })).getWallet()
    expect(w).toEqual({ purchases: [expect.objectContaining({ id: 'c' })] })
    expect(coinBalance(140, w)).toBe(40)
    expect(createWalletRepository(memoryStore({ [WALLET_KEY]: '{bad' })).getWallet()).toEqual(
      EMPTY_WALLET,
    )
  })
})
