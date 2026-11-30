// Dummy accounts for LOCAL testing. Refuses to run against anything but this computer.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const status = JSON.parse(
  execFileSync('npx', ['supabase', 'status', '-o', 'json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }),
)
const url = status.API_URL
if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
  throw new Error('Refusing to seed: this is not a local database.')
}

// Only VITE_ values ever reach the browser. The password and the service key never do.
const file = '.env.local'
const env = Object.fromEntries(
  (existsSync(file) ? readFileSync(file, 'utf8') : '')
    .split('\n')
    .filter((l) => l.includes('='))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
)
env.VITE_SUPABASE_URL = url
env.VITE_SUPABASE_KEY = status.PUBLISHABLE_KEY ?? status.ANON_KEY
env.SEED_PASSWORD ??= `run-${randomBytes(9).toString('hex')}-7`
writeFileSync(
  file,
  Object.entries(env)
    .map(([k, v]) => `${k}=${v}\n`)
    .join(''),
  { mode: 0o600 },
)

const db = createClient(url, status.SECRET_KEY ?? status.SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})
const ok = ({ data, error }) => {
  if (error) throw error
  return data
}
const year = new Date().getFullYear()
const day = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10)

const PEOPLE = [
  // key, nickname, real name, coach?, body, class, sex, age, category, has data, goal s/km, metres up per run
  [
    'coach',
    'CoachCora',
    'Cora Testova',
    true,
    'female',
    'trail-runner',
    'women',
    38,
    'universal',
    true,
    290,
    80,
  ],
  [
    'trail',
    'HillHugo',
    'Hugo Testovic',
    false,
    'male',
    'trail-runner',
    'men',
    36,
    'trail',
    true,
    350,
    420,
  ],
  [
    'beginner',
    'SofaSam',
    'Sam Testak',
    false,
    'male',
    'old-shirt',
    'men',
    45,
    'universal',
    false,
    420,
    null,
  ],
  [
    'asphalt',
    'FlatFiona',
    'Fiona Testova',
    false,
    'female',
    'marathon',
    'women',
    27,
    'asphalt',
    true,
    200,
    5,
  ],
  [
    'stranger',
    'StrangerStan',
    'Stan Testak',
    true,
    'male',
    'street',
    'men',
    52,
    'asphalt',
    false,
    330,
    null,
  ],
]

const existing = ok(await db.auth.admin.listUsers({ perPage: 1000 })).users
const ids = {}
for (const p of PEOPLE) {
  const [key, nickname, real_name, is_coach, body, cls, sex, age, category, has_data, goal, up] = p
  const email = `${key}@shortpace.test`
  const old = existing.find((u) => u.email === email)
  if (old) ok(await db.auth.admin.deleteUser(old.id)) // fresh start; cascades to all rows
  const { user } = ok(
    await db.auth.admin.createUser({ email, password: env.SEED_PASSWORD, email_confirm: true }),
  )
  const id = (ids[key] = user.id)
  ok(await db.from('account').insert({ id, nickname, real_name, is_coach }))
  ok(
    await db.from('avatar').insert({
      account_id: id,
      body,
      class: cls,
      skin: '#c68642',
      hair: 'short',
      hair_color: '#3b2a1a',
      shirt_color: '#e4572e',
      shorts_style: 'charcoal',
      shoe_type: category === 'trail' ? 'hill' : 'street',
      shoe_color: '#f8fafc',
    }),
  )
  ok(
    await db.from('runner_profile').insert({
      account_id: id,
      sex,
      birth_year: year - age,
      distance_class: '10k',
      category,
      has_data,
      run_days: ['tue', 'thu', 'sat'],
      long_run_day: 'sat',
      goal_pace_s: goal,
      longest_run_km: has_data ? 10 : 2,
      class_chosen_on: day(56),
    }),
  )
  if (has_data) {
    ok(
      await db.from('run').insert(
        Array.from({ length: 12 }, (_, i) => ({
          account_id: id,
          date: day(2 + i * 4),
          distance_km: 6 + (i % 4),
          duration_s: (6 + (i % 4)) * (340 + (up ?? 0) / 5),
          elevation_gain_m: up,
          type: ['easy', 'fast', 'easy', 'long'][i % 4],
          effort: 4 + (i % 4),
          source: 'garmin',
        })),
      ),
    )
  }
}
for (const t of ['trail', 'beginner', 'asphalt']) {
  const c = ok(
    await db
      .from('coaching')
      .insert({ coach_id: ids.coach, trainee_id: ids[t], status: 'active' })
      .select('id')
      .single(),
  )
  ok(await db.from('conversation').insert({ coaching_id: c.id }))
}
console.log(`Seeded: ${PEOPLE.map((p) => `${p[0]}@shortpace.test`).join(', ')}`)
console.log('Password: SEED_PASSWORD in .env.local (never committed).')
