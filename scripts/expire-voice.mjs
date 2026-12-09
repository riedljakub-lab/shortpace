// Deletes recordings older than 90 days, and uploads that never became a message. LOCAL database only.
// Listening already stops at 90 days by a database rule; this removes the files themselves.
import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'

const status = JSON.parse(
  execFileSync('npx', ['supabase', 'status', '-o', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }),
)
if (!['127.0.0.1', 'localhost'].includes(new URL(status.API_URL).hostname)) {
  throw new Error('Refusing to delete: this is not a local database.')
}
const db = createClient(status.API_URL, status.SECRET_KEY ?? status.SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})
const ok = ({ data, error }) => {
  if (error) throw error
  return data
}

let total = 0
for (;;) {
  const paths = ok(await db.rpc('voice_to_delete').limit(100)).map((r) => r.path)
  if (!paths.length) break
  // Through the storage API: deleting only the database row would leave the file on disk.
  const removed = ok(await db.storage.from('voice').remove(paths))
  ok(await db.rpc('voice_deleted', { p_paths: paths }))
  total += removed.length
  if (!removed.length) throw new Error('Some recordings could not be deleted.')
}
console.log(`Expired voice recordings deleted: ${total}`)
