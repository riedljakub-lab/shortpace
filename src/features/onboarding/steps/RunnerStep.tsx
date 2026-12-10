import { RUNNERS, runnerLook } from '../../../config/runners'
import { RunnerAvatar } from '../../../ui/RunnerAvatar'
import { RaceCategoryField } from '../../profile/RaceCategoryField'
import { RadioCards, TextField } from '../../../ui/form'
import { useDragScroll } from '../../../ui/useDragScroll'
import type { RunnerId } from '../../../config/runners'
import type { StepProps } from '../stepProps'

const FREE = RUNNERS.filter((r) => r.price === 0)

/** One swipeable row: about 2½ runners show on a phone, 4½ on a wide screen. */
function RunnerRow({
  sex,
  value,
  onChange,
}: {
  sex: 'women' | 'men'
  value: RunnerId
  onChange: (runner: RunnerId) => void
}) {
  const slider = useDragScroll()
  return (
    <RadioCards
      scrollRef={slider}
      name="runner"
      legend="Your runner"
      tile
      className="snap-x snap-mandatory auto-cols-[37%] grid-flow-col overflow-x-auto overscroll-x-contain p-1 pb-3 sm:auto-cols-[20.5%] [&>label]:snap-start [&>label]:px-0.5"
      options={FREE.map((r) => {
        const v = runnerLook(r.id, sex)
        return {
          value: r.id,
          label: v.name,
          description: v.tagline,
          visual: (
            <RunnerAvatar runner={r.id} sex={sex} level={1} crop="tile" size={104} decorative />
          ),
        }
      })}
      value={value}
      onChange={onChange}
    />
  )
}

export function RunnerStep({ draft, update, errors }: StepProps) {
  const sex = draft.sex
  const picked = sex ? runnerLook(draft.look.runner, sex) : null
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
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
        <RaceCategoryField
          bare
          value={sex}
          onChange={(sex) => update({ sex })}
          error={errors.sex}
        />
      </div>
      {sex && picked ? (
        <div className="flex flex-col gap-4">
          {/* The one you picked, whole and big: the shorts are the point. */}
          <div className="flex items-center gap-5 rounded-xl border border-hairline bg-surface p-4 shadow-card">
            <RunnerAvatar runner={draft.look.runner} sex={sex} level={1} size={96} decorative />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-xl font-bold tracking-tight">{picked.name}</p>
              <p className="text-muted">{picked.tagline}</p>
            </div>
          </div>
          <RunnerRow
            sex={sex}
            value={draft.look.runner}
            onChange={(runner) => update({ look: { runner } })}
          />
        </div>
      ) : (
        <p className="text-sm text-muted">Choose Women or Men to see the runners.</p>
      )}
    </div>
  )
}
