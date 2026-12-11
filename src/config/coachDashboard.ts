/*
 * COACH DASHBOARD settings. PLACEHOLDER values; TODO: confirm with a running coach.
 * The limits for "big jump" and "tired" live in guard.ts, so coach and runner see the same.
 */
export const COACH_DASHBOARD = {
  /** This many planned run days without a run, within the last full days → needs attention. */
  missed: { count: 2, windowDays: 7 },
  /** A big jump is shown for this many days, today included. */
  jumpDays: 7,
  /** "Plan kept" on the squad's Plan tab looks back this far. */
  keptDays: 28,
  /** Runs read from the server. 90: "ran regularly in the last 3 months" needs them all. */
  runDays: 90,
} as const
