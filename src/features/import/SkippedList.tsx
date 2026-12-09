import { summariseSkipped, type SkippedRow } from '../../import/buildImport'

// eslint-disable-next-line react-refresh/only-export-components
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function SkippedList({ skipped }: { skipped: SkippedRow[] }) {
  if (!skipped.length) return null
  return (
    <ul aria-label="Skipped rows" className="flex flex-col gap-1 text-sm">
      {summariseSkipped(skipped).map(({ reason, rows }) => (
        <li key={reason}>
          <span className="font-semibold">{reason}</span>{' '}
          <span className="text-muted">
            ({rows.length === 1 ? 'row' : 'rows'} {rows.join(', ')})
          </span>
        </li>
      ))}
    </ul>
  )
}
