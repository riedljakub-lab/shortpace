import { DISTANCE_CLASSES, distanceClass } from '../../../config/distances'
import { CLASS_LOCK_DAYS } from '../../../config/profileRules'
import { RadioCards, TextField } from '../../../ui/form'
import type { StepProps } from '../stepProps'

export function GoalStep({ draft, update, errors }: StepProps) {
  const target = draft.distanceClass ? distanceClass(draft.distanceClass).label : 'your race'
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
        />
        <p className="text-sm text-muted">
          Your first {CLASS_LOCK_DAYS} days stay on this distance. After that you can switch, for a
          few coins.
        </p>
      </div>
      <TextField
        id="goalPace"
        label="Goal pace (min/km)"
        hint={`The speed you want to hold for the ${target}. Format minutes:seconds, like 5:30.`}
        placeholder="5:30"
        autoComplete="off"
        value={draft.goalPace}
        onChange={(e) => update({ goalPace: e.target.value })}
        error={errors.goalPace}
        className="max-w-56"
      />
      <TextField
        id="realName"
        label="Real name"
        hint="Only you and your coach see it."
        autoComplete="name"
        maxLength={100}
        value={draft.realName}
        onChange={(e) => update({ realName: e.target.value })}
        error={errors.realName}
      />
      <RadioCards
        name="sex"
        legend="Race category"
        options={[
          { value: 'women', label: 'Women' },
          { value: 'men', label: 'Men' },
        ]}
        value={draft.sex}
        onChange={(sex) => update({ sex, sexPicked: true })}
        error={errors.sex}
        className="grid-cols-2 max-w-sm"
        compact
      />
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={draft.isCoach}
          onChange={(e) => update({ isCoach: e.target.checked })}
          className="mt-1 size-5 accent-accent"
        />
        <span>
          <span className="font-medium">I am also a coach</span>
          <span className="block text-sm text-muted">
            Opens the coach screens. You only see a runner’s data after they accept you.
          </span>
        </span>
      </label>
    </div>
  )
}
