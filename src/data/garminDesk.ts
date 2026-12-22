import type { SupabaseClient } from '@supabase/supabase-js'
import { GARMIN_LOGIN_ORIGIN } from '../config/garmin'

export interface GarminLink {
  connectedAt: string
  /** The runner let Garmin share activities with ShortPace. */
  activityExport: boolean
}
export type Started = { url: string } | 'not-allowed' | 'too-many' | 'failed'
export type Finished = 'connected' | 'taken' | 'expired' | 'failed'

/** Garmin Connect for the logged-in runner. Reads throw when the server can't be reached. */
export interface GarminDesk {
  allowed(): Promise<boolean>
  link(): Promise<GarminLink | null>
  start(): Promise<Started>
  finish(code: string, state: string): Promise<Finished>
  disconnect(): Promise<boolean>
}

/** The HTTP status of a failed server-function call, or 0 when there was none. */
function statusOf(error: unknown): number {
  const context = (error as { context?: unknown } | null)?.context
  return context instanceof Response ? context.status : 0
}

export function createGarminDesk(db: SupabaseClient): GarminDesk {
  return {
    async allowed() {
      const { data, error } = await db.rpc('garmin_allowed')
      if (error) throw error
      return data === true
    },
    async link() {
      const { data, error } = await db.rpc('my_garmin')
      if (error) throw error
      const row = (Array.isArray(data) ? data[0] : null) as
        { connected_at?: unknown; activity_export?: unknown } | null | undefined
      return row && typeof row.connected_at === 'string'
        ? { connectedAt: row.connected_at, activityExport: row.activity_export === true }
        : null
    },
    async start() {
      const { data, error } = await db.functions.invoke('garmin-connect', { method: 'POST' })
      if (error) {
        const status = statusOf(error)
        return status === 403 ? 'not-allowed' : status === 429 ? 'too-many' : 'failed'
      }
      const url = (data as { url?: unknown } | null)?.url
      // Never follow an address that isn't Garmin's login page.
      if (typeof url !== 'string') return 'failed'
      try {
        return new URL(url).origin === GARMIN_LOGIN_ORIGIN ? { url } : 'failed'
      } catch {
        return 'failed'
      }
    },
    async finish(code, state) {
      const { error } = await db.functions.invoke('garmin-finish', {
        method: 'POST',
        body: { code, state },
      })
      if (!error) return 'connected'
      const status = statusOf(error)
      return status === 409 ? 'taken' : status === 410 ? 'expired' : 'failed'
    },
    async disconnect() {
      const { error } = await db.functions.invoke('garmin-disconnect', { method: 'POST' })
      return !error
    },
  }
}
