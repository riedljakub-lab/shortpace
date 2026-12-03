import { RUNNERS } from '../../../config/runners'
import { RunnerAvatar } from '../../../ui/RunnerAvatar'
import { RaceCategoryField } from '../../profile/RaceCategoryField'
import { RadioCards, TextField } from '../../../ui/form'
import type { StepProps } from '../stepProps'

const FREE = RUNNERS.filter((r) => r.price === 0)
const FOR_COINS = RUNNERS.length - FREE.length

export function RunnerStep({ draft, update, errors }: StepProps) {
  return (
    <div className="flex flex-col gap-8">
      <TextField
        id="nickname"
        label="Nickname"
        hint="Shown in the app. 2 to 24 characters."
        autoComplete="nickname"
        maxLength={40}
        value={draft.nickname}
        onChange={(e) => update({ nickname: e.target.value })}
        error={errors.nickname}
      />
      <RaceCategoryField value={draft.sex} onChange={(sex) => update({ sex })} error={errors.sex} />
      <div className="flex flex-col gap-2">
        <RadioCards
          name="runner"
          legend="Your runner"
          compact
          className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
          options={FREE.map((r) => ({
            value: r.id,
            label: r.name,
            description: r.tagline,
            visual: <RunnerAvatar runner={r.id} level={1} size={64} decorative />,
          }))}
          value={draft.look.runner}
          onChange={(runner) => update({ look: { runner } })}
        />
        <p className="text-sm text-muted">
          {FOR_COINS} more runners wait in the Shop, for coins you earn by running. Your shorts get
          shorter as your pace gets faster.
        </p>
      </div>
    </div>
  )
}
