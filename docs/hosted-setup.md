# Turning on accounts for the live site

The live site is browser-only until three **repository variables** exist. All the code for accounts
is already merged. This page is the checklist: what **you** set up (accounts, keys, DNS), what the
**app** does with it, and how to switch on and off.

> Not legal advice. Have someone qualified read the privacy notice and terms before sign-up opens.

## 0. What is public and what is secret

| Value                                             | Where it goes                                                 | Public?                                    |
| ------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------ |
| Supabase project URL                              | repo variable `VITE_SUPABASE_URL`, repo secret `SUPABASE_URL` | yes (ships in the page)                    |
| Supabase **publishable** key (`sb_publishable_…`) | repo variable `VITE_SUPABASE_KEY`                             | yes, by design                             |
| Supabase **secret** key (`sb_secret_…`)           | repo secret `SUPABASE_SECRET_KEY` only                        | **no**: never in chat, code, or a variable |
| Database password                                 | your password manager; typed into `supabase link`             | **no**                                     |
| Turnstile **site** key                            | repo variable `VITE_TURNSTILE_SITE_KEY`                       | yes                                        |
| Turnstile **secret** key                          | Supabase dashboard, captcha settings                          | **no**                                     |
| SMTP password                                     | Supabase dashboard, SMTP settings                             | **no**                                     |

Repository variables and secrets: GitHub, the repo, **Settings > Secrets and variables > Actions**.

## 1. Supabase project (you)

1. Create a Supabase account and a **new project in an EU region** (for example Frankfurt).
   Choose a plan with **daily backups**; check the current pricing and limits first.
2. Save the database password in your password manager.
3. In **Project Settings > API keys**, note the project URL and the publishable key. Send both to
   Claude (they are public). Copy the **secret** key straight into the GitHub secret
   `SUPABASE_SECRET_KEY`, and the URL into the secret `SUPABASE_URL`.

## 2. Database (you run three commands; Claude gives the project ref)

```bash
npx supabase login
```

```bash
npx supabase link --project-ref YOUR_PROJECT_REF
```

```bash
npx supabase db push
```

`db push` applies every file in `supabase/migrations` in order, including the private `voice`
bucket and the chat's realtime publication. Migrations are only ever added, never edited.

## 3. Email (you)

1. A domain you own, and an email service with SMTP (for example Resend, Postmark, Brevo).
2. Add the service's **SPF and DKIM** records to your domain's DNS, and wait until it says verified.
3. Supabase: **Authentication > Emails > SMTP settings**: host, port, user, password, sender
   `ShortPace <no-reply@your-domain>`. Supabase's built-in sender only suits testing.

## 4. Auth settings (you, in the Supabase dashboard)

Same rules as the local `supabase/config.jsonc`:

- **URL configuration**: site URL `https://riedljakub-lab.github.io/shortpace/`; redirect URLs:
  the same address.
- **Sign in / providers > Email**: email provider on, **confirm email on**.
- **Passwords**: minimum length **10**, requirement **letters and digits**.
- **Rate limits**: keep the defaults; email sending is limited by your SMTP service too.
- **Attack protection > Captcha**: on, provider **Turnstile**, paste the Turnstile **secret**.

## 5. Bot protection (you)

Cloudflare dashboard, **Turnstile > Add site**: hostname `riedljakub-lab.github.io`, widget mode
**Managed**. Send Claude the **site key**; put the **secret key** into Supabase (step 4).

## 6. Privacy notice details (you)

The name and email that answer for the data. They go into `src/config/legal.ts` and are shown on
the privacy page and terms. Until then they are placeholders, and those pages stay hidden.

## 7. Dark launch (Claude, with you clicking two emails)

The live site is still browser-only. Claude runs the app on this computer against the hosted
project (a gitignored `.env.hosted`, `npx vite --mode hosted`) and checks, with throwaway
accounts: sign-up with the bot check, the confirmation email (you click it), login, password
reset (you click it), coach invitation between two accounts, text and voice chat, Download all
my data, Delete my account, and a voice cleanup dry run in **Actions > Voice cleanup > Run
workflow**. Throwaway accounts are deleted afterwards.

## 8. Switch on (Claude, after you say "flip")

```bash
gh variable set VITE_SUPABASE_URL --body "https://YOUR_PROJECT_REF.supabase.co"
```

```bash
gh variable set VITE_SUPABASE_KEY --body "sb_publishable_..."
```

```bash
gh variable set VITE_TURNSTILE_SITE_KEY --body "0x..."
```

```bash
gh workflow run deploy.yml
```

Then check the live site: sign up, confirm, log in, invite, chat, export, delete, the privacy
notice and terms are visible, no console errors.

## 9. Switch off (rollback, about a minute)

```bash
gh variable delete VITE_SUPABASE_URL
```

```bash
gh variable delete VITE_SUPABASE_KEY
```

```bash
gh workflow run deploy.yml
```

The site is browser-only again. The hosted data stays as it was; people's browser-only data was
never touched.

## 10. Running it

- **Voice cleanup** runs every hour (Actions > Voice cleanup). It deletes recordings after 90 days
  and recordings left behind by deleted accounts.
- **Database tests** run in CI on every push (job `db`).
- **Backups**: the plan's daily backups; restore from the Supabase dashboard (Database > Backups).
  Deleted accounts age out of backups on the plan's schedule, as the privacy notice says.
- **Requests from people** (questions, export or deletion by hand) go to the contact email.
