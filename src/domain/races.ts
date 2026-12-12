import type { WeekPlan } from './plan'

export interface UpcomingRace {
  date: string
  name: string
  km?: number
  /** The time the coach set, in minutes. */
  min?: number
}

/** Races in the plan from today on, soonest first. One the coach took out again doesn't count. */
export function upcomingRaces(weeks: readonly WeekPlan[], today: string): UpcomingRace[] {
  return weeks
    .flatMap((w) => w.days)
    .filter((d) => !d.free && d.session.focus === 'race' && d.date >= today)
    .map((d) => ({
      date: d.date,
      name: d.session.title,
      km: d.session.targetKm,
      min: d.session.targetMin,
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** 105 → "1:45 h", 45 → "45 min". */
export const raceTime = (min: number): string =>
  min < 60 ? `${min} min` : `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} h`
