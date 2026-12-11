import { parseRun } from './runSchema'
import { describe, expect, it } from 'vitest'
import { SAMPLE_PROFILE, sampleRun } from '../test/fixtures'
import {
  createBadgeRepository,
  createPreferencesRepository,
  createProfileRepository,
  createRunRepository,
  PROFILE_KEY,
  RUNS_KEY,
  type KeyValueStore,
} from './storage'

function memoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

const brokenStore: KeyValueStore = {
  getItem: () => {
    throw new Error('storage blocked')
  },
  setItem: () => {
    throw new Error('storage full')
  },
  removeItem: () => {
    throw new Error('storage blocked')
  },
}

describe('preferences repository: last seen level', () => {
  it('remembers the last celebrated level and ignores garbage', () => {
    const store = memoryStore()
    const repo = createPreferencesRepository(store)
    expect(repo.getLastSeenLevel()).toBeNull()
    repo.setLastSeenLevel(3)
    expect(repo.getLastSeenLevel()).toBe(3)
    repo.clearLastSeenLevel()
    expect(repo.getLastSeenLevel()).toBeNull()
    expect(() => createPreferencesRepository(brokenStore).clearLastSeenLevel()).not.toThrow()
    repo.setLastSeenLevel(3)
    store.setItem('shortpace:lastSeenLevel', '42')
    expect(repo.getLastSeenLevel()).toBeNull()
    expect(createPreferencesRepository(brokenStore).getLastSeenLevel()).toBeNull()
  })
})

describe('profile repository', () => {
  it('returns null before onboarding', () => {
    expect(createProfileRepository(memoryStore()).getProfile()).toBeNull()
  })

  it('round-trips a profile exactly', () => {
    const repo = createProfileRepository(memoryStore())
    expect(repo.saveProfile(SAMPLE_PROFILE)).toBe(true)
    expect(repo.getProfile()).toEqual(SAMPLE_PROFILE)
  })

  it('round-trips every baseline kind', () => {
    const repo = createProfileRepository(memoryStore())
    for (const baseline of [{ kind: 'unknown' }, { kind: 'easyPace', secPerKm: 400 }] as const) {
      repo.saveProfile({ ...SAMPLE_PROFILE, baseline })
      expect(repo.getProfile()?.baseline).toEqual(baseline)
    }
  })

  it('deletes the profile', () => {
    const repo = createProfileRepository(memoryStore())
    repo.saveProfile(SAMPLE_PROFILE)
    repo.deleteProfile()
    expect(repo.getProfile()).toBeNull()
  })

  it('rejects corrupted, old-format or invalid data instead of crashing', () => {
    const cases = [
      'not json{',
      JSON.stringify(SAMPLE_PROFILE), // missing the { version, profile } wrapper
      JSON.stringify({ version: 999, profile: SAMPLE_PROFILE }),
      JSON.stringify({
        version: 1,
        profile: { ...SAMPLE_PROFILE, look: undefined, avatarId: 'look-1', persona: 'unicorn' },
      }),
      JSON.stringify({ version: 1, profile: { ...SAMPLE_PROFILE, runDays: ['funday'] } }),
      JSON.stringify({ version: 1, profile: { ...SAMPLE_PROFILE, age: '34' } }),
      JSON.stringify({ version: 1, profile: { ...SAMPLE_PROFILE, baseline: { kind: 'race' } } }),
    ]
    for (const raw of cases) {
      const repo = createProfileRepository(memoryStore({ [PROFILE_KEY]: raw }))
      expect(repo.getProfile(), raw.slice(0, 40)).toBeNull()
    }
  })

  it('reports a failed save and never crashes when storage is missing or broken', () => {
    for (const store of [null, brokenStore]) {
      const repo = createProfileRepository(store)
      expect(repo.saveProfile(SAMPLE_PROFILE)).toBe(false)
      expect(repo.getProfile()).toBeNull()
      expect(() => repo.deleteProfile()).not.toThrow()
    }
  })
})

describe('run repository', () => {
  it('starts empty', () => {
    expect(createRunRepository(memoryStore()).listRuns()).toEqual([])
  })

  it('round-trips runs, including optional fields', () => {
    const repo = createRunRepository(memoryStore())
    const full = sampleRun({
      id: 'run-2',
      avgHeartRate: 152,
      notes: 'Windy',
      splitsSecPerKm: [330, 325],
      createdAt: '2026-11-20T19:00:00.000Z',
    })
    expect(repo.saveRuns([sampleRun(), full])).toBe(true)
    expect(repo.listRuns()).toEqual([full, sampleRun()])
  })

  it('lists newest first (by date, then by when it was logged)', () => {
    const repo = createRunRepository(memoryStore())
    repo.saveRuns([
      sampleRun({ id: 'old', date: '2026-11-01' }),
      sampleRun({ id: 'new-early', date: '2026-11-20', createdAt: '2026-11-20T07:00:00Z' }),
      sampleRun({ id: 'new-late', date: '2026-11-20', createdAt: '2026-11-20T19:00:00Z' }),
    ])
    expect(repo.listRuns().map((r) => r.id)).toEqual(['new-late', 'new-early', 'old'])
  })

  it('skips broken entries but keeps the good ones', () => {
    const raw = JSON.stringify({
      version: 1,
      runs: [
        sampleRun(),
        { ...sampleRun({ id: 'x' }), effort: 11 },
        { ...sampleRun({ id: 'y' }), type: 'sprint' },
        { ...sampleRun({ id: 'z' }), distanceKm: -5 },
        'nonsense',
      ],
    })
    const repo = createRunRepository(memoryStore({ [RUNS_KEY]: raw }))
    expect(repo.listRuns().map((r) => r.id)).toEqual(['run-1'])
  })

  it('never crashes on corrupted data or broken storage', () => {
    expect(createRunRepository(memoryStore({ [RUNS_KEY]: '{oops' })).listRuns()).toEqual([])
    for (const store of [null, brokenStore]) {
      const repo = createRunRepository(store)
      expect(repo.saveRuns([sampleRun()])).toBe(false)
      expect(repo.listRuns()).toEqual([])
    }
  })
})

describe('badge repository', () => {
  it('keeps ids once, and only id-like ones come back', () => {
    const store = memoryStore()
    const repo = createBadgeRepository(store)
    expect(repo.list()).toEqual([])
    repo.keep(['a', 'b'])
    repo.keep(['b', 'c'])
    expect(repo.list()).toEqual(['a', 'b', 'c'])
    repo.clear()
    expect(repo.list()).toEqual([])
    expect(store.getItem('shortpace:badges')).toBeNull()
    expect(() => createBadgeRepository(brokenStore).clear()).not.toThrow()
    store.setItem('shortpace:badges', JSON.stringify(['ok', 7, '<script>', 'x'.repeat(41)]))
    expect(repo.list()).toEqual(['ok'])
    store.setItem('shortpace:badges', '{')
    expect(repo.list()).toEqual([])
    store.setItem('shortpace:badges', '{"a":1}')
    expect(repo.list()).toEqual([])
  })
  it('a broken browser storage is not an error', () => {
    const repo = createBadgeRepository(brokenStore)
    expect(repo.list()).toEqual([])
    expect(() => repo.keep(['a'])).not.toThrow()
  })
})

describe('run focus', () => {
  it('keeps sprints, hills or intervals on fast runs, and refuses it anywhere else', () => {
    const fast = sampleRun({ type: 'fast', focus: 'hills' })
    expect(parseRun(fast)?.focus).toBe('hills')
    expect(parseRun(sampleRun())?.focus).toBeUndefined() // old runs load as they were
    expect(parseRun({ ...fast, focus: 'swim' })).toBeNull()
    expect(parseRun({ ...fast, type: 'easy' })).toBeNull()
  })
})
