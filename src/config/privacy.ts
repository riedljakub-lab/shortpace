/**
 * Which wording of the privacy notice people agree to when they make an account. Goes up when the
 * notice changes in a way that needs new agreement. Keep in step with private.privacy_version()
 * in supabase/migrations: the database refuses an account made with any other number.
 */
export const PRIVACY_VERSION = 1
