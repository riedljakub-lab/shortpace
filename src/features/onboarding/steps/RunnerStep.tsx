import { SHORTS_STYLES, shortsStyle } from '../../../config/cosmetics'
import {
  FACIAL_HAIRS,
  HAIR_COLORS,
  HAIRS,
  RUNNER_CLASSES,
  SHIRT_COLORS,
  SHOE_COLORS,
  SHOE_TYPES,
  SKINS,
  type Look,
} from '../../../config/look'
import { Avatar } from '../../../ui/Avatar'
import { RadioCards, TextField } from '../../../ui/form'
import { Swatches } from '../../../ui/Swatches'
import type { StepProps } from '../stepProps'

const cards = <T extends string>(list: readonly { id: T; name: string }[]) =>
  list.map((o) => ({ value: o.id, label: o.name }))
const SMALL = 'grid-cols-2 sm:grid-cols-4'
const FREE_SHORTS = SHORTS_STYLES.filter((s) => s.price === 0)

export function RunnerStep({ draft, update, errors }: StepProps) {
  const { look } = draft
  const set = (patch: Partial<Look>) => update({ look: { ...look, ...patch } })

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
      <div className="flex flex-col gap-2">
        <RadioCards
          name="sex"
          legend="Race category"
          options={[
            { value: 'women', label: 'Women' },
            { value: 'men', label: 'Men' },
          ]}
          value={draft.sex}
          onChange={setCategory}
          error={errors.sex}
          className="max-w-sm grid-cols-2"
          compact
        />
        <p className="text-sm text-muted">Sets your runner’s body and your age category.</p>
      </div>
      <RadioCards
        name="runnerClass"
        legend="Class (just for fun, it never changes your plan)"
        options={RUNNER_CLASSES.map((c) => ({
          value: c.id,
          label: c.name[look.body],
          description: c.tagline,
        }))}
        value={look.runnerClass}
        onChange={(runnerClass) => set({ runnerClass })}
      />
      <Swatches
        name="skin"
        legend="Skin"
        options={SKINS}
        value={look.skin}
        onChange={(skin) => set({ skin })}
      />
      <RadioCards
        name="hair"
        legend="Hair"
        options={cards(HAIRS)}
        value={look.hair}
        onChange={(hair) => set({ hair })}
        className={SMALL}
        compact
      />
      <Swatches
        name="hairColor"
        legend="Hair color"
        options={HAIR_COLORS}
        value={look.hairColor}
        onChange={(hairColor) => set({ hairColor })}
      />
      <RadioCards
        name="facialHair"
        legend="Facial hair"
        options={cards(FACIAL_HAIRS)}
        value={look.facialHair}
        onChange={(facialHair) => set({ facialHair })}
        className={SMALL}
        compact
      />
      <Swatches
        name="shirtColor"
        legend="Shirt"
        options={SHIRT_COLORS}
        value={look.shirtColor}
        onChange={(shirtColor) => set({ shirtColor })}
      />
      <Swatches
        name="shorts"
        legend="Shorts"
        options={FREE_SHORTS}
        value={draft.shorts}
        onChange={(shorts) => update({ shorts })}
      />
      <RadioCards
        name="shoeType"
        legend="Shoes"
        options={cards(SHOE_TYPES)}
        value={look.shoeType}
        onChange={(shoeType) => set({ shoeType })}
        className="grid-cols-1 sm:grid-cols-3"
        compact
      />
      <Swatches
        name="shoeColor"
        legend="Shoe color"
        options={SHOE_COLORS}
        value={look.shoeColor}
        onChange={(shoeColor) => set({ shoeColor })}
      />
    </div>
  )
}
