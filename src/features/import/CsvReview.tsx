import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  FIELD_LABELS,
  IMPORT_FIELDS,
  REQUIRED_FIELDS,
  type ImportField,
} from '../../config/importRules'
import { runTypeLabel } from '../../config/runTypes'
import { formatShortDate } from '../../domain/dates'
import { intensityLabel, intensityOf } from '../../domain/intensity'
import { formatDuration, formatKm, formatPace, paceFromTime } from '../../domain/pace'
import type { Run } from '../../domain/types'
import type { ImportPlan } from '../../import/buildImport'
import type { ParsedCsv } from '../../import/csv'
import { Button } from '../../ui/Button'
import { RadioCards, SelectField } from '../../ui/form'
import { plural, SkippedList } from './SkippedList'

const PREVIEW_ROWS = 10
export type Mapping = Partial<Record<ImportField, string>>

const COLUMNS = ['Date', 'Distance', 'Time', 'Pace', 'Climbing', 'Beats', 'Intensity', 'Type']
/** Without heart rate there are no beats and no intensity. */
const HEART_COLUMNS = [5, 6]
const columnsFor = (heart: boolean) => COLUMNS.filter((_, i) => heart || !HEART_COLUMNS.includes(i))

function cells(r: Run, maxHr: number | null, heart: boolean): string[] {
  const intensity = maxHr === null ? null : intensityOf(r, maxHr)
  const beats = [r.avgHeartRate, r.maxHeartRate]
  const all = [
    formatShortDate(r.date),
    `${formatKm(r.distanceKm)} km`,
    formatDuration(r.durationSec),
    `${formatPace(paceFromTime(r.durationSec, r.distanceKm))} /km`,
    r.elevationGainM === undefined ? 'climbing unknown' : `${r.elevationGainM} m up`,
    beats.some((b) => b !== undefined)
      ? `${beats.map((b) => b ?? '–').join(' / ')} bpm`
      : 'no beats',
    intensity === null ? 'no intensity' : intensityLabel(intensity),
    runTypeLabel(r.type),
  ]
  return heart ? all : all.filter((_, i) => !HEART_COLUMNS.includes(i))
}

/** One list of runs: cards on a phone, a table from 640 px. Roles survive the display change. */
function Preview({ runs, maxHr, heart }: { runs: Run[]; maxHr: number | null; heart: boolean }) {
  const columns = columnsFor(heart)
  return (
    <div className="sm:overflow-x-auto">
      <table role="table" className="w-full text-left text-sm max-sm:block">
        <caption className="sr-only">
          Runs found (first {PREVIEW_ROWS}).{heart ? ' Beats: average / max' : ''}
        </caption>
        {/* The table roles are repeated on purpose: display:flex on phones makes some browsers drop the table meaning. */}
        {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
        <thead role="rowgroup" className="max-sm:sr-only">
          <tr role="row" className="border-b border-line">
            {columns.map((c) => (
              <th
                key={c}
                role="columnheader"
                scope="col"
                className="py-2 pr-3 font-semibold whitespace-nowrap"
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        {/* eslint-disable-next-line jsx-a11y/no-redundant-roles */}
        <tbody role="rowgroup" className="max-sm:flex max-sm:flex-col max-sm:gap-2">
          {runs.slice(0, PREVIEW_ROWS).map((r) => (
            <tr
              key={r.id}
              role="row"
              className="max-sm:flex max-sm:flex-wrap max-sm:gap-x-3 max-sm:rounded-xl max-sm:border max-sm:border-line max-sm:p-3 sm:border-b sm:border-line sm:last:border-0"
            >
              {cells(r, maxHr, heart).map((text, i) => (
                <td
                  key={columns[i]}
                  // eslint-disable-next-line jsx-a11y/no-interactive-element-to-noninteractive-role -- see above
                  role="cell"
                  className="whitespace-nowrap tabular-nums first:font-semibold max-sm:first:w-full sm:py-1.5 sm:pr-3"
                >
                  {text}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {runs.length > PREVIEW_ROWS ? (
        <p className="mt-2 text-sm text-muted">
          …and {plural(runs.length - PREVIEW_ROWS, 'more run')}.
        </p>
      ) : null}
    </div>
  )
}

/**
 * Preview first. The columns stay hidden unless something is wrong: you say so, or we couldn't
 * read the file without help. Used by the import screen and by onboarding.
 */
export function CsvReview({
  csv,
  mapping,
  setMapping,
  unit,
  setUnit,
  plan,
  maxHr,
  heart = true,
  verb,
  busy = false,
  onAccept,
  children,
}: {
  csv: ParsedCsv
  mapping: Mapping
  setMapping: (change: (m: Mapping) => Mapping) => void
  unit: 'km' | 'mi'
  setUnit: (unit: 'km' | 'mi') => void
  plan: ImportPlan | null
  maxHr: number | null
  /** false for accounts: the preview shows no beats or intensity. */
  heart?: boolean
  /** "use" or "import": what happens on Yes. */
  verb: string
  busy?: boolean
  onAccept: () => void
  children: ReactNode
}) {
  const missing = REQUIRED_FIELDS.filter((f) => !mapping[f])
  const count = plan?.runs.length ?? 0
  // Stays open once it had to open, so it doesn't vanish while someone is fixing things.
  const [fixing, setFixing] = useState(missing.length > 0 || count === 0)
  const fixHeading = useRef<HTMLHeadingElement>(null)
  const asked = useRef(false)

  useEffect(() => {
    if (fixing && asked.current) fixHeading.current?.focus()
  }, [fixing])

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="preview-heading" className="flex flex-col gap-4">
        <h2 id="preview-heading" className="text-xl font-bold tracking-tight">
          {plural(count, 'run')} found
        </h2>
        <p role="status" className="text-muted empty:hidden">
          {missing.length
            ? `Tell us below which column has: ${missing.map((f) => FIELD_LABELS[f]).join(', ')}.`
            : count === 0
              ? 'We couldn’t read any new run. Check the columns below.'
              : ''}
        </p>
        {plan && count ? <Preview runs={plan.runs} maxHr={maxHr} heart={heart} /> : null}
        {plan?.skipped.length ? (
          <details className="text-sm">
            <summary className="cursor-pointer font-medium">
              {plural(plan.skipped.length, 'row')} skipped
            </summary>
            <div className="mt-2">
              <SkippedList skipped={plan.skipped} />
            </div>
          </details>
        ) : null}

        {count ? (
          <div className="flex flex-col gap-3 rounded-xl border border-hairline bg-surface shadow-card p-4">
            <p className="text-lg font-semibold">Does this look right?</p>
            <div className="flex flex-wrap gap-3">
              <Button onClick={onAccept} disabled={busy} data-focus-first>
                {busy ? 'Saving…' : `Yes, ${verb} ${plural(count, 'run')}`}
              </Button>
              {fixing ? null : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    asked.current = true
                    setFixing(true)
                  }}
                >
                  No, fix it
                </Button>
              )}
            </div>
          </div>
        ) : null}
      </section>

      {fixing ? (
        <section aria-labelledby="columns-heading" className="flex flex-col gap-4">
          <div>
            <h2
              ref={fixHeading}
              id="columns-heading"
              tabIndex={-1}
              className="text-xl font-bold tracking-tight outline-none"
            >
              Fix the columns
            </h2>
            <p className="text-sm text-muted">
              Match each item with your file. The runs above change as you go.
            </p>
          </div>
          <RadioCards
            name="unit"
            legend="Distances in the file are in"
            options={[
              { value: 'km', label: 'Kilometres', description: 'Climbing in metres' },
              { value: 'mi', label: 'Miles', description: 'Climbing in feet' },
            ]}
            value={unit}
            onChange={setUnit}
            className="max-w-sm grid-cols-2"
            compact
          />
          <div className="grid gap-3 sm:grid-cols-2">
            {IMPORT_FIELDS.map((field) => {
              const column = mapping[field]
              const required = REQUIRED_FIELDS.includes(field)
              const samples = column
                ? csv.rows
                    .map((row) => row[column]?.trim())
                    .filter(Boolean)
                    .slice(0, 3)
                : []
              return (
                <div
                  key={field}
                  className="flex min-w-0 flex-col gap-2 rounded-lg border border-hairline bg-paper p-4"
                >
                  <SelectField
                    id={`map-${field}`}
                    label={`${FIELD_LABELS[field]}${required ? '' : ' (optional)'}`}
                    value={column ?? ''}
                    onChange={(e) =>
                      setMapping((m) => ({ ...m, [field]: e.target.value || undefined }))
                    }
                    error={required && !column ? 'Pick the column with this.' : undefined}
                  >
                    <option value="">Not in this file</option>
                    {csv.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </SelectField>
                  {samples.length ? (
                    <ul
                      aria-label={`Examples for ${FIELD_LABELS[field]}`}
                      className="text-sm text-muted"
                    >
                      {samples.map((s, i) => (
                        <li key={i} className="truncate">
                          {s}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              )
            })}
          </div>
        </section>
      ) : null}
      {children}
    </div>
  )
}
