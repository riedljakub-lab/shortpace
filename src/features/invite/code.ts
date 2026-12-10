/** "k7qm-4xpd " → "K7QM4XPD" */
export const cleanCode = (text: string): string => text.toUpperCase().replace(/[^A-Z0-9]/g, '')
/** Easier to read aloud: K7QM-4XPD */
export const showCode = (code: string): string =>
  code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code
/** Behind the #, so the code never reaches a server log. */
export const inviteLink = (code: string): string =>
  `${window.location.origin}${window.location.pathname}#/invite/${code}`

// The code waits in this browser while someone logs in or creates an account. Not just this tab:
// the confirmation email opens a new one. Kept for a day; after that, the link has to be opened again.
const KEY = 'shortpace:invite'
const KEEP_MS = 24 * 60 * 60 * 1000

export const pendingCode = {
  get(): string | null {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as {
        code?: unknown
        at?: unknown
      } | null
      if (typeof saved?.code !== 'string' || typeof saved.at !== 'number') return null
      if (Date.now() - saved.at > KEEP_MS) {
        localStorage.removeItem(KEY)
        return null
      }
      return saved.code
    } catch {
      return null
    }
  },
  set(code: string) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }))
    } catch {
      // Private mode: the link has to be opened again after logging in.
    }
  },
  clear() {
    try {
      localStorage.removeItem(KEY)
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
