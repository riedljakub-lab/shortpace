import type { Run } from './types'

/** The runs without heart rate, and how many of them had some. */
export function withoutHeartRate(runs: readonly Run[]): { runs: Run[]; stripped: number } {
  let stripped = 0
  const clean = runs.map((run) => {
    if (run.avgHeartRate === undefined && run.maxHeartRate === undefined) return run
    stripped += 1
    const { avgHeartRate: _avg, maxHeartRate: _max, ...rest } = run
    void _avg
    void _max
    return rest
  })
  return { runs: clean, stripped }
}

/** One sentence for the person, or null when nothing was left out. */
export function heartRateLeftOut(stripped: number): string | null {
  return stripped === 0
    ? null
    : `Heart rate isn’t stored in accounts, so it was left out of ${stripped} ${stripped === 1 ? 'run' : 'runs'}.`
}
