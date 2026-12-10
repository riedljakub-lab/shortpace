// Deletes voice recordings older than 90 days, and uploads that never became a message (also the
// recordings of deleted accounts), on the HOSTED project. Run hourly by
// .github/workflows/voice-cleanup.yml. The local stack has its own script: expire-voice.mjs.
//
// Needs SUPABASE_URL and SUPABASE_SECRET_KEY in the environment (GitHub secrets). Never prints
// either. --dry-run lists how many would go and deletes nothing.
import { createClient } from '@supabase/supabase-js'

// The project's base address. Accept a copied API address too (…supabase.co/rest/v1/).
const url = process.env.SUPABASE_URL?.trim()
  .replace(/\/rest\/v1\/?$/, '')
  .replace(/\/+$/, '')
const key = process.env.SUPABASE_SECRET_KEY
const dryRun = process.argv.includes('--dry-run')

if (!url || !key) {
  // Before the hosted project exists the secrets are not set: nothing to do, and not an error.
  console.log('No SUPABASE_URL or SUPABASE_SECRET_KEY: no hosted project yet, nothing to clean.')
  process.exit(0)
}
// https only; plain http is allowed for this computer, to rehearse against the local stack.
const { protocol, hostname } = new URL(url)
if (protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(hostname)) {
  throw new Error('SUPABASE_URL must start with https://')
}

const db = createClient(url, key, { auth: { persistSession: false } })
const ok = ({ data, error }) => {
  if (error) throw new Error(`Cleanup failed: ${error.message}`)
  return data
}

const BATCH = 100
let total = 0
if (dryRun) {
  const paths = ok(await db.rpc('voice_to_delete'))
  console.log(`Dry run: ${paths.length} recording(s) would be deleted.`)
  process.exit(0)
}
for (;;) {
  const paths = ok(await db.rpc('voice_to_delete').limit(BATCH)).map((r) => r.path)
  if (!paths.length) break
  // Through the storage API: deleting only the database row would leave the file behind.
  const removed = ok(await db.storage.from('voice').remove(paths))
  ok(await db.rpc('voice_deleted', { p_paths: paths }))
  total += removed.length
  if (!removed.length) throw new Error('Some recordings could not be deleted.')
}
console.log(`Expired voice recordings deleted: ${total}`)
