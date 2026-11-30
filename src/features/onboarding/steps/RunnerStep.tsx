import { SHORTS_STYLES, shortsStyle } from '../../../config/cosmetics'
import { Avatar } from '../../../ui/Avatar'
import { RaceCategoryField } from '../../profile/RaceCategoryField'
import { TextField } from '../../../ui/form'
import { LookFields } from '../../profile/LookFields'
import { Swatches } from '../../../ui/Swatches'
import type { StepProps } from '../stepProps'

const FREE_SHORTS = SHORTS_STYLES.filter((s) => s.price === 0)

export function RunnerStep({ draft, update, errors }: StepProps) {
  const { look } = draft

  /** One answer, two uses: the race category and the avatar's body. */
  function setCategory(sex: 'women' | 'men') {
    update({ sex, look: { ...look, body: sex === 'women' ? 'female' : 'male' } })
  }

  return (
    // scroll-mt: a field focused with the keyboard must not hide under the sticky preview.
    <div className="flex flex-col gap-8 [&_input]:scroll-mt-60">
      {/* Stays in view while you scroll through the options. */}
      <div className="sticky top-0 z-10 -mx-4 flex justify-center border-b border-line bg-canvas py-2">
        <Avatar
          look={look}
          shortsColor={shortsStyle(draft.shorts).color}
          className="h-40 w-auto sm:h-52"
        />
      </div>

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
      <RaceCategoryField value={draft.sex} onChange={setCategory} error={errors.sex} />
      <LookFields
        look={look}
        onChange={(next) => update({ look: next })}
        shorts={
          <Swatches
            name="shorts"
            legend="Shorts"
            options={FREE_SHORTS}
            value={draft.shorts}
            onChange={(shorts) => update({ shorts })}
          />
        }
      />
    </div>
  )
}
