/** "k7qm-4xpd " → "K7QM4XPD" */
export const cleanCode = (text: string): string => text.toUpperCase().replace(/[^A-Z0-9]/g, '')
/** Easier to read aloud: K7QM-4XPD */
export const showCode = (code: string): string =>
  code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code
/** Behind the #, so the code never reaches a server log. */
export const inviteLink = (code: string): string =>
  `${window.location.origin}${window.location.pathname}#/invite/${code}`

// The code waits in this tab while someone logs in or creates an account.
const KEY = 'shortpace:invite'
export const pendingCode = {
  get(): string | null {
    try {
      return sessionStorage.getItem(KEY)
    } catch {
      return null
    }
  },
  set(code: string) {
    try {
      sessionStorage.setItem(KEY, code)
    } catch {
      // Private mode: the link has to be opened again after logging in.
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(KEY)
    } catch {
      // nothing was kept
    }
  },
}

export const END_WARNING = {
  runner: (coach: string) =>
    `End coaching with ${coach}? They lose access to your data and the chat at once. You keep your plan, runs and messages. Only a new invitation can start it again.`,
  coach: (runner: string) =>
    `End coaching ${runner}? You lose access to their plan, runs and the chat at once, and they keep them. Only a new invitation can start it again.`,
}
