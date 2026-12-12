/*
 * OVERTRAINING GUARD settings. PLACEHOLDER values; TODO: confirm with the running coach.
 * Warnings from the guard never block, and can never be dismissed or bought away with coins.
 */

export const GUARD_RULES = {
  /**
   * Single-run spike (the primary guard): a run more than this much longer than the
   * longest run of the previous 30 days gets a warning. 0.10 = 10%.
   */
  spikeThreshold: 0.1,
  spikeWindowDays: 30,

  /**
   * Pace on a logged run against the goal pace. Zone 2 and long runs: faster than the goal (give
   * or take `onGoalSec`) is too fast. Any session: this much faster is out of hand. 0.2 = 20%.
   */
  pace: { onGoalSec: 5, wayFaster: 0.2 },

  /** Effort rule: this many EASY runs rated at least `minEffort` within `windowDays` → rest day. */
  effortRule: { minEffort: 8, count: 2, windowDays: 7 },
} as const
