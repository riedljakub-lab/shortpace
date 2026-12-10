import { useAchievements, type Achievements } from '../../progress/useAchievements'
import { RewardPanel } from '../progress/RewardPanel'
import { useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import { REQUIRED_FIELDS } from '../../config/importRules'
import { todayIso } from '../../domain/dates'
import { buildImport, type SkippedRow } from '../../import/buildImport'
import { guessMapping, parseCsvText, type ParsedCsv } from '../../import/csv'
import { useData } from '../../data/dataContext'
import { afterSave } from '../../data/dataSource'
import { useProfile } from '../../profile/profileContext'
import { heartRateShown } from '../../config/privacy'
import { heartRateLeftOut, withoutHeartRate } from '../../domain/heartRate'
import { personalMaxHr } from '../../domain/intensity'
import { useRuns } from '../../runs/runsContext'
import { CsvReview, type Mapping } from './CsvReview'
import { plural, SkippedList } from './SkippedList'
import { Button } from '../../ui/Button'
import { GarminExport } from '../../ui/GarminExport'
import { Notice } from '../../ui/Notice'
import { newRunId } from '../log/runDraft'

type Stage =
  | { kind: 'choose' }
  | { kind: 'map'; id: string; csv: ParsedCsv }
  | {
      kind: 'done'
      imported: number
      skipped: SkippedRow[]
      saved: boolean
      leftOut: string | null
    }

export function ImportPage() {
  const { runs, addRuns } = useRuns()
  const { profile } = useProfile()
  const { source } = useData()
  const [busy, setBusy] = useState(false)
  // The exact runs of a failed attempt, so trying again can't import them twice.
  const attempt = useRef<{ key: string; plan: ReturnType<typeof buildImport> } | null>(null)
  const [stage, setStage] = useState<Stage>({ kind: 'choose' })
  const [mapping, setMapping] = useState<Mapping>({})
  const [unit, setUnit] = useState<'km' | 'mi'>('km')
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const today = todayIso()

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const csv = parseCsvText(await file.text())
    if (!csv.headers.length || !csv.rows.length) {
      setError('This file has no rows we can read. Is it the CSV export from Garmin Connect?')
      return
    }
    attempt.current = null
    setError(null)
    setMapping(guessMapping(csv.headers))
    setStage({ kind: 'map', id: newRunId(), csv })
  }

  const chooseButton = (label: string, variant: 'primary' | 'secondary' = 'primary') => (
    <Button variant={variant} onClick={() => fileRef.current?.click()}>
      {label}
    </Button>
  )

  const missingRequired = REQUIRED_FIELDS.filter((f) => !mapping[f])
  const plan =
    stage.kind === 'map' && missingRequired.length === 0
      ? buildImport(stage.csv, { mapping, unit }, runs, {
          today,
          now: new Date(),
          newId: newRunId,
          age: profile?.age,
        })
      : null

  const heart = heartRateShown(source.kind === 'account')
  const now = useAchievements(source.weeks)
  const [before, setBefore] = useState<Achievements | null>(null)

  function handleImport() {
    if (stage.kind !== 'map' || busy) return
    const key = JSON.stringify([mapping, unit])
    // Build again at the moment of import, so ids and timestamps are fresh.
    const final =
      attempt.current?.key === key
        ? attempt.current.plan
        : buildImport(stage.csv, { mapping, unit }, runs, {
            today,
            now: new Date(),
            newId: newRunId,
            age: profile?.age,
          })
    attempt.current = { key, plan: final }
    const kept = heart ? { runs: final.runs, stripped: 0 } : withoutHeartRate(final.runs)
    setBusy(true)
    setBefore(now)
    afterSave(addRuns(kept.runs), (saved) => {
      setBusy(false)
      if (!saved && source.kind === 'account') {
        setError('We couldn’t save these runs. Nothing was lost; please try again.')
        return
      }
      attempt.current = null
      setError(null)
      setStage({
        kind: 'done',
        imported: final.runs.length,
        skipped: final.skipped,
        saved,
        leftOut: heartRateLeftOut(kept.stripped),
      })
    })
  }

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Import from Garmin
        </h1>
        <p className="text-muted">
          {source.kind === 'account'
            ? 'The file is read here in your browser. Only the runs you import are saved to your account.'
            : 'The file is read here in your browser. Nothing is uploaded anywhere.'}
        </p>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        aria-label="Choose a Garmin CSV export"
        className="sr-only"
        tabIndex={-1}
        onChange={handleFile}
      />
      <div role="status">{error ? <Notice tone="warning">{error}</Notice> : null}</div>

      {stage.kind === 'choose' ? (
        <section aria-labelledby="how-heading" className="flex flex-col gap-4">
          <h2 id="how-heading" className="text-xl font-bold tracking-tight">
            Export your activities
          </h2>
          <ol className="flex list-decimal flex-col gap-1 pl-5">
            <li>
              <GarminExport />
            </li>
            <li>Before exporting, scroll down on that page to load all the runs you want.</li>
            <li>Pick that file here.</li>
          </ol>
          <div>{chooseButton('Choose CSV file')}</div>
        </section>
      ) : null}

      {stage.kind === 'map' ? (
        <>
          <CsvReview
            key={stage.id}
            csv={stage.csv}
            mapping={mapping}
            setMapping={setMapping}
            unit={unit}
            setUnit={setUnit}
            plan={plan}
            maxHr={
              heart && profile && plan ? personalMaxHr(profile.age, [...runs, ...plan.runs]) : null
            }
            heart={heart}
            verb="import"
            busy={busy}
            onAccept={handleImport}
          >
            <p className="text-sm text-muted">
              Type and effort are estimated from the title, distance{heart ? ' and heart rate' : ''}
              . Imported runs count for your charts and levels; only runs since you started earn XP
              and coins.
            </p>
            <div>{chooseButton('Choose another file', 'secondary')}</div>
          </CsvReview>
        </>
      ) : null}

      {stage.kind === 'done' ? (
        <section aria-labelledby="done-heading" className="flex flex-col gap-4">
          <h2 id="done-heading" className="text-xl font-bold tracking-tight">
            Imported {plural(stage.imported, 'run')}
          </h2>
          {stage.leftOut ? <Notice>{stage.leftOut}</Notice> : null}
          {!stage.saved ? (
            <Notice tone="warning">
              This browser didn’t let us save them (private mode?). They’ll be gone when you close
              the tab.
            </Notice>
          ) : null}
          <div aria-live="polite">
            {before && now && (source.kind === 'browser' || now.events !== before.events) ? (
              <RewardPanel before={before} after={now} calm compact />
            ) : null}
          </div>
          {stage.skipped.length ? (
            <div className="flex flex-col gap-2">
              <p>Skipped {plural(stage.skipped.length, 'row')}:</p>
              <SkippedList skipped={stage.skipped} />
            </div>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <Link
              to="/log"
              className="font-semibold text-accent underline-offset-4 hover:underline"
            >
              See your runs
            </Link>
            <Link to="/" className="font-semibold text-accent underline-offset-4 hover:underline">
              Open the dashboard
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  )
}
