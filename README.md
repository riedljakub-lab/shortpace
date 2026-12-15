# ShortPace

**Shorter shorts. Faster pace.**

A gamified running app. Pick a pixel runner; as your pace gets closer to your goal, their shorts get shorter.

Live: https://riedljakub-lab.github.io/shortpace/

> Not medical advice. ShortPace gives training ideas, not a diagnosis.

## What it does

- **Plan:** a weekly plan built from your distance, schedule and fitness.
- **Log:** add a run, or import a Garmin CSV export. Climbing and heart rate are used when you have them.
- **Dashboard:** pace against your goal, by run type and distance, over a range from 1 month to all time.
- **Home:** level, XP and coins, week streak, badges, and where you stand against your goal pace.
- **Shop:** spend coins on new runners (21 to pick from).
- **Backup:** export everything as a file, import it on another device, or delete it all in Settings.

## Two ways to run it

|                          | Where                               | Data                                             | Login, coach, messages                                  |
| ------------------------ | ----------------------------------- | ------------------------------------------------ | ------------------------------------------------------- |
| **Browser only**         | The live site and `npm run dev`     | Stays in your browser. Nothing is sent anywhere. | Not available                                           |
| **With a local backend** | `npm run dev` plus a local Supabase | In a local database                              | Accounts, coaches, invitations, chat and voice messages |

The live site is browser-only until accounts are switched on. Turning them on (hosted Supabase, email, bot check) and off again is described step by step in [docs/hosted-setup.md](docs/hosted-setup.md).

## Run it

You need Node 26 (see `.nvmrc`).

```bash
npm ci
npm run dev
```

That is the browser-only version. To try the coach features as well, you also need Docker:

```bash
npm run db:start   # local Supabase
npm run db:seed    # dummy accounts, with a password written to .env.local (never committed)
npm run dev
```

`npm run db:stop` shuts the database down again.

## Check it

```bash
npm run lint       # eslint and prettier
npm test           # app tests
npm run build      # type check and production build
npm run db:test    # database tests (needs the local Supabase running)
```

GitHub runs lint, tests and build on every change. The database tests run locally only.

## How it is built

Vite, React, TypeScript and Tailwind. Data goes through one of two sources (`src/data/`): the browser's storage, or Supabase. The database rules live in `supabase/migrations`, and who may read what is decided there, not in the app. Pure logic (pace, levels, plans, ranges, badges) is in `src/domain/` with tests next to it.

Pushing to `main` builds the site and publishes it to GitHub Pages.

## Licence

ShortPace is open source under the [GNU Affero General Public License v3.0](LICENSE), or any later version. You may use, change and share it. If you run a changed version for other people, for example as a website, you must share your changes under the same licence.

The licence covers the code only. Keys for outside services (Supabase, Garmin, Turnstile) are never in this repository: anyone running their own copy needs their own.
