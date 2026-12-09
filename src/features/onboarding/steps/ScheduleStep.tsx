import { WEEKDAYS } from '../../../domain/dates'
import { CheckboxChips } from '../../../ui/form'
import { BirthYearField } from '../BirthYearField'
import type { StepProps } from '../stepProps'

export function ScheduleStep({ draft, update, errors }: StepProps) {
  return (
    <div className="flex flex-col gap-8">
      <BirthYearField
        value={draft.birthYear}
        sex={draft.sex}
        error={errors.birthYear}
        onChange={(birthYear) => update({ birthYear })}
      />
      <CheckboxChips
        name="runDays"
        legend="Which days can you run?"
        hint="Pick the days that really work. Rest days count too: they earn XP."
        options={WEEKDAYS.map((d) => ({ value: d.id, label: d.label, short: d.short }))}
        values={draft.runDays}
        onChange={(runDays) => update({ runDays })}
        error={errors.runDays}
      />
    </div>
  )
}
