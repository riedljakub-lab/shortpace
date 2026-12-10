import { useRef, useState, type ChangeEvent } from 'react'
import { REQUIRED_FIELDS } from '../../../config/importRules'
import { CATEGORIES, TERRAINS } from '../../../config/terrain'
import { heartRateShown } from '../../../config/privacy'
import { heartRateLeftOut, withoutHeartRate } from '../../../domain/heartRate'
import { todayIso } from '../../../domain/dates'
import { needsTerrain } from '../../../domain/goalCheck'
import { buildImport } from '../../../import/buildImport'
import { guessMapping, parseCsvText, type ParsedCsv } from '../../../import/csv'
import { Button } from '../../../ui/Button'
import { FieldError, RadioCards } from '../../../ui/form'
import { Notice } from '../../../ui/Notice'
import { CsvReview, type Mapping } from '../../import/CsvReview'
import { plural } from '../../import/SkippedList'
import { newRunId } from '../../log/runDraft'
import { runLog } from '../../../storage/storage'
import { personalMaxHr } from '../../../domain/intensity'
import { draftAge } from '../draft'
import type { StepProps } from '../stepProps'
import { fromYesNo, toYesNo, YES_NO } from '../yesNo'

export function DataStep({
  draft,
  update,
  errors,
  online = false,
}: StepProps & { online?: boolean }) {
  // Online, these runs go into an account, which keeps no heart rate.
  const heart = heartRateShown(online)
  const [leftOut, setLeftOut] = useState<string | null>(null)
  const [file, setFile] = useState<{ id: string; csv: ParsedCsv } | null>(null)
  const [mapping, setMapping] = useState<Mapping>({})
  const [unit, setUnit] = useState<'km' | 'mi'>('km')
  const [problem, setProblem] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  // Runs this browser kept from before accounts existed: offered for the new account.
  const [saved] = useState(() => (online ? runLog.listRuns() : []))
  const today = todayIso()
  const age = draftAge(draft)

  const ready = file && REQUIRED_FIELDS.every((f) => mapping[f])
  const build = () =>
    ready
      ? buildImport(file.csv, { mapping, unit }, [], {
          today,
          now: new Date(),
          newId: newRunId,
          age,
        })
      : null
  const plan = build()

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0]
    event.target.value = ''
    if (!chosen) return
    const csv = parseCsvText(await chosen.text().catch(() => ''))
    if (!csv.headers.length || !csv.rows.length) {
      setProblem('This file has no rows we can read. Is it the CSV export from Garmin Connect?')
      return
    }
    setProblem(null)
    setMapping(guessMapping(csv.headers))
    setFile({ id: newRunId(), csv })
    update({ runs: [], terrain: null }) // the old file's runs no longer count
  }

  function acceptRuns() {
    const final = build()
    if (!final?.runs.length) return
    const kept = heart ? { runs: final.runs, stripped: 0 } : withoutHeartRate(final.runs)
    setLeftOut(heartRateLeftOut(kept.stripped))
    update({ runs: kept.runs, terrain: null })
    setFile(null)
  }

  function takeSaved() {
    const kept = withoutHeartRate(saved)
    setLeftOut(heartRateLeftOut(kept.stripped))
    setFile(null)
    update({ hasData: true, runs: kept.runs, terrain: null })
  }

  const choose = (label: string) => (
    <Button variant="secondary" onClick={() => fileRef.current?.click()} data-focus-first>
      {label}
    </Button>
  )

  return (
    <div className="flex flex-col gap-8">
      <RadioCards
        name="category"
        legend="What do you run?"
        options={CATEGORIES.map((c) => ({ value: c.id, label: c.name, description: c.tagline }))}
        value={draft.category}
        onChange={(category) => update({ category })}
        error={errors.category}
        className="grid-cols-2"
      />
      {saved.length && !draft.runs.length ? (
        <div className="flex flex-col gap-3 rounded-lg border border-hairline bg-canvas p-4">
          <p>
            This browser has <strong>{plural(saved.length, 'run')}</strong> saved from before. Bring
            them into your account?
          </p>
          <div>
            <Button variant="secondary" onClick={takeSaved}>
              Use these {plural(saved.length, 'run')}
            </Button>
          </div>
        </div>
      ) : null}
      <RadioCards
        name="hasData"
        legend="Do you have running data?"
        options={YES_NO}
        value={toYesNo(draft.hasData)}
        onChange={(v) => update({ hasData: fromYesNo(v) })}
        error={errors.hasData}
        className="max-w-xs grid-cols-2"
        compact
      />

      {draft.hasData ? (
        <div data-invalid={errors.runs ? true : undefined} className="flex flex-col gap-4">
          <p className="text-muted">
            <a
              href="https://connect.garmin.com/modern/activities"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-accent underline"
            >
              Open your Garmin activities
            </a>{' '}
            and press Export CSV, top right. The file is read here in your browser; only your runs
            are saved, when you create your account.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            aria-label="Choose a Garmin CSV export"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => void handleFile(e)}
          />
          {file ? (
            <CsvReview
              key={file.id}
              csv={file.csv}
              mapping={mapping}
              setMapping={setMapping}
              unit={unit}
              setUnit={setUnit}
              plan={plan}
              maxHr={heart && age !== null && plan ? personalMaxHr(age, plan.runs) : null}
              heart={heart}
              verb="use"
              onAccept={acceptRuns}
            >
              <div>{choose('Choose another file')}</div>
            </CsvReview>
          ) : draft.runs.length ? (
            <div className="flex flex-col gap-3">
              <p role="status">
                <strong>{plural(draft.runs.length, 'run')}</strong> ready. They’re saved with your
                account.
              </p>
              <div>{choose('Choose another file')}</div>
            </div>
          ) : (
            <div>{choose('Choose CSV file')}</div>
          )}
          <div role="status">
            {problem ? <Notice tone="warning">{problem}</Notice> : null}
            {leftOut && !file ? <Notice>{leftOut}</Notice> : null}
          </div>
          {errors.runs ? <FieldError id="runs-error">{errors.runs}</FieldError> : null}
        </div>
      ) : null}

      {draft.hasData && draft.category && needsTerrain(draft.category, draft.runs, today) ? (
        <RadioCards
          name="terrain"
          legend="Some runs have no climbing. How hilly are they usually?"
          options={TERRAINS.map((t) => ({
            value: t.id,
            label: t.name,
            description: t.climbPerKm ? `About ${t.climbPerKm} m up per km` : 'No climbing',
          }))}
          value={draft.terrain}
          onChange={(terrain) => update({ terrain })}
          error={errors.terrain}
          className="grid-cols-2"
          compact
        />
      ) : null}
    </div>
  )
}
