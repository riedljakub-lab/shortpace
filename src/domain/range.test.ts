import { describe, expect, it } from 'vitest'
import { sampleRun } from '../test/fixtures'
import {
  addMonths,
  bucketFor,
  bucketStart,
  parseRange,
  periodEnd,
  periodStarts,
  rangeStart,
  runsInRange,
} from './range'

const today = '2026-12-04'

describe('time ranges', () => {
  it('reads the range from the address, 3M otherwise', () => {
    expect(parseRange('1y')).toBe('1y')
    expect(parseRange('ytd')).toBe('ytd')
    expect(parseRange(null)).toBe('3m')
    expect(parseRange('10y')).toBe('3m')
    expect(parseRange('1Y')).toBe('3m')
  })

  it('moves by whole months, keeping the day where it exists', () => {
    expect(addMonths('2026-12-04', -3)).toBe('2026-09-04')
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28')
    expect(addMonths('2028-03-31', -1)).toBe('2028-02-29') // leap year
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15')
    expect(addMonths('2026-11-30', 2)).toBe('2027-01-30')
    expect(addMonths('2026-12-04', -60)).toBe('2021-12-04')
  })

  it('starts each range the day after the same date back then, so 1M is one month long', () => {
    expect(rangeStart('1m', today, [])).toBe('2026-11-05')
    expect(rangeStart('3m', today, [])).toBe('2026-09-05')
    expect(rangeStart('1y', today, [])).toBe('2025-12-05')
    expect(rangeStart('5y', today, [])).toBe('2021-12-05')
  })

  it('YTD starts on 1 January, also on 1 January itself', () => {
    expect(rangeStart('ytd', today, [])).toBe('2026-01-01')
    expect(rangeStart('ytd', '2027-01-01', [])).toBe('2027-01-01')
  })

  it('All starts at your first run, or today with no runs', () => {
    const runs = [sampleRun({ date: '2025-06-10' }), sampleRun({ id: 'b', date: '2024-03-14' })]
    expect(rangeStart('all', today, runs)).toBe('2024-03-14')
    expect(rangeStart('all', today, [])).toBe(today)
    expect(rangeStart('all', today, [sampleRun({ date: '2027-01-01' })])).toBe(today)
  })

  it('keeps runs from the first to the last day, both included', () => {
    const runs = ['2026-09-04', '2026-09-05', today, '2026-12-05'].map((date) =>
      sampleRun({ id: date, date }),
    )
    expect(runsInRange(runs, '2026-09-05', today).map((r) => r.date)).toEqual(['2026-09-05', today])
  })

  it('shows every run up to 3 months, weeks up to 2 years, months beyond', () => {
    const b = (id: Parameters<typeof rangeStart>[0]) => bucketFor(rangeStart(id, today, []), today)
    expect(['1m', '3m'].map((id) => b(id as '1m'))).toEqual(['run', 'run'])
    expect(['6m', 'ytd', '1y', '2y'].map((id) => b(id as '6m'))).toEqual([
      'week',
      'week',
      'week',
      'week',
    ])
    expect(b('5y')).toBe('month')
    // The longest 3M (31 May back to 1 Mar) is still every run; 93 days is not.
    expect(bucketFor(rangeStart('3m', '2026-05-31', []), '2026-05-31')).toBe('run')
    expect(bucketFor('2026-03-01', '2026-06-02')).toBe('week')
    // All follows how long you've been running.
    expect(bucketFor('2026-11-20', today)).toBe('run')
  })

  it('groups by Monday weeks and calendar months', () => {
    expect(bucketStart('2026-12-04', 'week')).toBe('2026-11-30')
    expect(bucketStart('2026-11-30', 'week')).toBe('2026-11-30')
    expect(bucketStart('2026-12-04', 'month')).toBe('2026-12-01')
    expect(periodStarts('2026-11-05', today, 'week')).toEqual([
      '2026-11-02',
      '2026-11-09',
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
    ])
    expect(periodStarts('2026-10-31', today, 'month')).toEqual([
      '2026-10-01',
      '2026-11-01',
      '2026-12-01',
    ])
    expect(periodEnd('2026-11-30', 'week')).toBe('2026-12-06')
    expect(periodEnd('2028-02-01', 'month')).toBe('2028-02-29')
    expect(periodEnd('2026-12-01', 'month')).toBe('2026-12-31')
  })
})

describe('year periods', () => {
  it('counts calendar years from the one holding start', () => {
    expect(periodStarts('2024-06-10', '2026-03-01', 'year')).toEqual([
      '2024-01-01',
      '2025-01-01',
      '2026-01-01',
    ])
    expect(periodEnd('2025-01-01', 'year')).toBe('2025-12-31')
  })
})
