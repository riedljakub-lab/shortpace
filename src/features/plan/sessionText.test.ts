import { describe, expect, it } from 'vitest'
import type { DayPlan, PlannedSession } from '../../domain/plan'
import { adjustText, dayAction, logLinkFor, sessionTarget } from './sessionText'

const session = (over: Partial<PlannedSession> = {}): PlannedSession => ({
  kind: 'easy',
  title: 'Easy run',
  detail: '',
  hard: false,
  targetKm: 8,
  ...over,
})
const day = (date: string, over: Partial<PlannedSession> = {}, extra: Partial<DayPlan> = {}) =>
  ({ day: 'wed', date, session: session(over), ...extra }) as DayPlan

describe('what a plan day asks of you', () => {
  const today = '2026-12-03'
  it('a planned run today or earlier without a run is to do; with a run it is done', () => {
    expect(dayAction(day('2026-12-03'), today, [])).toBe('todo')
    expect(dayAction(day('2026-12-01'), today, [])).toBe('todo')
    expect(dayAction(day('2026-12-01'), today, [{ date: '2026-12-01' }])).toBe('done')
  })
  it('asks nothing of future days, rest, strength or removed sessions', () => {
    expect(dayAction(day('2026-12-04'), today, [])).toBeNull()
    expect(dayAction(day(today, { kind: 'rest' }), today, [])).toBeNull()
    expect(dayAction(day(today, { kind: 'strength' }), today, [])).toBeNull()
    expect(dayAction(day(today, {}, { free: true }), today, [])).toBeNull()
  })
  it('long and quality sessions are runs too', () => {
    expect(dayAction(day(today, { kind: 'long' }), today, [])).toBe('todo')
    expect(dayAction(day(today, { kind: 'quality' }), today, [])).toBe('todo')
  })
})

describe('"Did it" and "Adjust"', () => {
  it('"Did it" opens Log filled in from the plan: date, type, km, minutes, focus, title', () => {
    expect(logLinkFor(day('2026-12-03'))).toBe('/log?date=2026-12-03&type=easy&km=8&title=Easy+run')
    expect(
      logLinkFor(
        day(
          '2026-12-03',
          { kind: 'quality', title: 'Hills', targetKm: 6.5, targetMin: 45, focus: 'hills' },
          { editedByCoach: true },
        ),
      ),
    ).toBe('/log?date=2026-12-03&type=fast&km=6.5&min=45&focus=hills&title=Hills&coach=1')
    expect(
      new URLSearchParams(
        logLinkFor(day('2026-12-03', { detail: '10 × 1 min sprint\n2 min walk' })).split('?')[1],
      ).get('note'),
    ).toBe('10 × 1 min sprint\n2 min walk')
    expect(
      logLinkFor(day('2026-12-03', { kind: 'long', targetKm: undefined, targetMin: 90 })),
    ).toBe('/log?date=2026-12-03&type=long&min=90&title=Easy+run')
  })
  it('"Adjust" starts a message about that session, for you to finish', () => {
    expect(adjustText(day('2026-12-03'))).toBe('About Thu 3 Dec, Easy run 8 km: ')
    expect(adjustText(day('2026-12-03', { title: 'Hills', targetKm: 6, targetMin: 45 }))).toBe(
      'About Thu 3 Dec, Hills 6 km · 45 min: ',
    )
  })
})

describe('a coach’s heart-rate range and climb', () => {
  it('follow the time', () => {
    expect(sessionTarget(session({ targetMin: 45, hrMin: 120, hrMax: 140, upM: 300 }))).toBe(
      '8 km · 45 min · 120–140 bpm · 300 m up',
    )
  })
  it('say which end of the range is set', () => {
    expect(sessionTarget(session({ hrMax: 140 }))).toBe('8 km · up to 140 bpm')
    expect(sessionTarget(session({ hrMin: 120 }))).toBe('8 km · from 120 bpm')
  })
})
