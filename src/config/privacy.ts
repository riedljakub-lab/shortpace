/**
 * Which wording of the privacy notice people agree to when they make an account. Goes up when the
 * notice changes in a way that needs new agreement. Keep in step with private.privacy_version()
 * in supabase/migrations: the database refuses an account made with any other number.
 */
export const PRIVACY_VERSION = 1

/**
 * Beta without health data: accounts keep no heart rate. The app neither asks for it nor shows it
 * there, and the database empties it (migration 20261216000001). The browser-only mode keeps it,
 * since it never leaves the person's own device. Turning this on later needs the explicit-consent
 * screen for health data and dropping that database trigger.
 */
export const ACCOUNTS_KEEP_HEART_RATE = false

/** Is heart rate asked for and shown? `inAccount`: the data goes to (or comes from) an account. */
export function heartRateShown(inAccount: boolean): boolean {
  return !inAccount || ACCOUNTS_KEEP_HEART_RATE
}
