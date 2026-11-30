// A coach with trainees in different situations, for LOCAL testing. Touches only its own accounts
// (…-demo@shortpace.test), which it makes fresh on every run. Same password as the other dummies.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const status = JSON.parse(
  execFileSync('npx', ['supabase', 'status', '-o', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }),
)
if (!['127.0.0.1', 'localhost'].includes(new URL(status.API_URL).hostname)) {
  throw new Error('Refusing to seed: this is not a local database.')
}
const password = /^SEED_PASSWORD=(.+)$/m.exec(readFileSync('.env.local', 'utf8'))?.[1]
if (!password) throw new Error('No SEED_PASSWORD in .env.local. Run "npm run db:seed" first.')

const db = createClient(status.API_URL, status.SECRET_KEY ?? status.SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})
const ok = ({ data, error }) => {
  if (error) throw error
  return data
}
const pad = (n) => String(n).padStart(2, '0')
/** Local date, n days ago. */
const day = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
/** A run n days ago. */
const run = (n, km, pace, over = {}) => ({
  date: day(n),
  distance_km: km,
  duration_s: Math.round(km * pace),
  elevation_gain_m: Math.round(km * 8),
  type: 'easy',
  effort: 4,
  avg_hr: 142,
  max_hr: 161,
  source: 'manual',
  ...over,
})
/** Every other day, from `from` days ago back to `to`. */
const every = (from, to, km, pace, over) =>
  Array.from({ length: Math.floor((to - from) / 2) + 1 }, (_, i) =>
    run(from + i * 2, km + (i % 3) * 0.5, pace, over),
  )

const PEOPLE = [
  { key: 'coach', nick: 'DemoCoach', sex: 'women', year: 1985, runs: every(2, 40, 8, 320) },
  // all good: trains regularly, wrote two messages
  {
    key: 'stella',
    nick: 'SteadyStella',
    sex: 'women',
    year: 1992,
    runs: every(1, 55, 7, 345),
    says: ['Hi coach!', 'Can I move the long run to Sunday?'],
  },
  // a big jump: 18 km after a longest run of about 8
  {
    key: 'jan',
    nick: 'JumpyJan',
    sex: 'men',
    year: 1988,
    runs: [
      run(2, 18, 350, { type: 'long', effort: 7, notes: 'Felt great, kept going' }),
      ...every(4, 50, 7, 340),
    ],
  },
  // tired: easy runs that felt hard, and slower
  {
    key: 'tom',
    nick: 'TiredTom',
    sex: 'men',
    year: 1979,
    runs: [
      run(1, 6, 385, { effort: 9, avg_hr: 168, max_hr: 182, notes: 'Legs like concrete' }),
      run(3, 6, 380, { effort: 8, avg_hr: 165, max_hr: 180 }),
      ...every(5, 50, 6.5, 350),
    ],
  },
  // trained, then stopped 12 days ago
  { key: 'mia', nick: 'MissingMia', sex: 'women', year: 1999, runs: every(12, 56, 6, 360) },
  // brand new, no runs at all
  { key: 'nora', nick: 'NewNora', sex: 'women', year: 2001, runs: [], novice: true },
  // has NO coach: for trying out invitations
  { key: 'fred', nick: 'FreeFred', sex: 'men', year: 1990, runs: every(2, 30, 5, 330), free: true },
]

const users = ok(await db.auth.admin.listUsers({ perPage: 1000 })).users
const ids = {}
for (const p of PEOPLE) {
  const email = `${p.key}-demo@shortpace.test`
  const old = users.find((u) => u.email === email)
  if (old) ok(await db.auth.admin.deleteUser(old.id))
  const { user } = ok(await db.auth.admin.createUser({ email, password, email_confirm: true }))
  const id = (ids[p.key] = user.id)
  const coach = p.key === 'coach'
  ok(
    await db.from('account').insert({
      id,
      nickname: p.nick,
      real_name: `${p.nick.replace(/([a-z])([A-Z])/, '$1 $2')} Testova`,
      is_coach: coach,
    }),
  )
  ok(
    await db.from('avatar').insert({
      account_id: id,
      body: p.sex === 'women' ? 'female' : 'male',
      class: ['trail-runner', 'street', 'gym', 'marathon', 'old-shirt'][PEOPLE.indexOf(p) % 5],
      skin: ['tan', 'fair', 'brown', 'light'][PEOPLE.indexOf(p) % 4],
      hair: p.sex === 'women' ? 'ponytail' : 'short',
      hair_color: ['brown', 'black', 'blond', 'auburn'][PEOPLE.indexOf(p) % 4],
      shirt_color: ['teal', 'orange', 'violet', 'blue'][PEOPLE.indexOf(p) % 4],
      shorts_style: ['navy', 'forest', 'black'][PEOPLE.indexOf(p) % 3],
      shoe_type: 'street',
      shoe_color: 'white',
    }),
  )
  ok(
    await db.from('runner_profile').insert({
      account_id: id,
      sex: p.sex,
      birth_year: p.year,
      distance_class: '10k',
      category: 'universal',
      has_data: false,
      run_days: ['mon', 'wed', 'fri', 'sun'],
      long_run_day: 'sun',
      goal_pace_s: 330,
      longest_run_km: p.novice ? 0 : 8,
      can_run_30_min: !p.novice,
      ran_regularly_3_months: !p.novice,
      class_chosen_on: day(56),
    }),
  )
  if (p.runs.length) ok(await db.from('run').insert(p.runs.map((r) => ({ ...r, account_id: id }))))
}
for (const p of PEOPLE) {
  if (p.key === 'coach' || p.free) continue
  const { id: coaching_id } = ok(
    await db
      .from('coaching')
      .insert({
        coach_id: ids.coach,
        trainee_id: ids[p.key],
        status: 'active',
        started_at: new Date(Date.now() - 50 * 86_400_000).toISOString(),
      })
      .select('id')
      .single(),
  )
  const chat = ok(await db.from('conversation').insert({ coaching_id }).select('id').single())
  for (const body of p.says ?? []) {
    ok(
      await db
        .from('message')
        .insert({ conversation_id: chat.id, sender_id: ids[p.key], kind: 'text', body }),
    )
  }
}
console.log('Coach: coach-demo@shortpace.test')
console.log(
  `Trainees: ${PEOPLE.filter((p) => p.key !== 'coach' && !p.free)
    .map((p) => p.nick)
    .join(', ')}`,
)
console.log('Without a coach, for invitations: fred-demo@shortpace.test')
console.log('Password: SEED_PASSWORD in .env.local (never committed).')
