import { RANGES, type RangeId } from '../../domain/range'
import { ChevronDownIcon, PlanIcon } from '../../ui/icons'

/**
 * Phones and tablets: the time range as one button in the app bar. The native picker (a wheel on
 * iOS, a sheet on Android) does the choosing.
 */
export function RangeButton({
  value,
  onChange,
}: {
  value: RangeId
  onChange: (id: RangeId) => void
}) {
  return (
    <span className="relative flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-hairline bg-paper px-3.5 text-sm font-semibold shadow-card has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-highlight lg:hidden">
      <PlanIcon width={18} height={18} aria-hidden="true" />
      <span aria-hidden="true">{RANGES.find((r) => r.id === value)?.label}</span>
      <ChevronDownIcon width={14} height={14} aria-hidden="true" />
      <select
        aria-label="Choose time range"
        value={value}
        onChange={(e) => onChange(e.target.value as RangeId)}
        className="absolute inset-0 w-full cursor-pointer appearance-none rounded-full text-base opacity-0"
      >
        {RANGES.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
    </span>
  )
}
