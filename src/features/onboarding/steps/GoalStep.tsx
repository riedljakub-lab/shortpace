import { DISTANCE_CLASSES, distanceClass } from '../../../config/distances'
import { CLASS_LOCK_DAYS } from '../../../config/profileRules'
import { RadioCards } from '../../../ui/form'
import { PaceField } from '../../../ui/PaceField'
import type { StepProps } from '../stepProps'

export function GoalStep({ draft, update, errors }: StepProps) {
  const target = draft.distanceClass
    ? `the ${distanceClass(draft.distanceClass).label}`
    : 'your race'
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <RadioCards
          name="distanceClass"
          legend="Your distance"
          options={DISTANCE_CLASSES.map((d) => ({
            value: d.id,
            label: d.label,
            description: d.blurb,
          }))}
          value={draft.distanceClass}
          onChange={(distanceClass) => update({ distanceClass })}
          error={errors.distanceClass}
          className="grid-cols-2"
        />
        <p className="text-sm text-muted">
          Your first {CLASS_LOCK_DAYS} days stay on this distance. After that you can switch, for a
          few coins.
        </p>
      </div>
      <PaceField
        id="goalPace"
        label="Goal pace (min:sec per km)"
        hint={`The speed you want to hold for ${target}, like 5:30.`}
        value={draft.goalPace}
        onChange={(goalPace) => update({ goalPace })}
        error={errors.goalPace}
      />
    </div>
  )
}
