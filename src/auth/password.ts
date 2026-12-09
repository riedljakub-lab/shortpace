/** Same rule as the server (supabase/config.jsonc): 10+ characters, letters and digits. */
export function passwordError(password: string): string | undefined {
  if (password.length < 10 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
    return 'Use at least 10 characters, with letters and numbers.'
  }
  return undefined
}
