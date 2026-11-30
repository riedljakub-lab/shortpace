import type { ReactNode } from 'react'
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
} from '../../config/look'
import { RadioCards } from '../../ui/form'
import { Swatches } from '../../ui/Swatches'

const cards = <T extends string>(list: readonly { id: T; name: string }[]) =>
  list.map((o) => ({ value: o.id, label: o.name }))
const SMALL = 'grid-cols-2 sm:grid-cols-4'

/** Everything about the look except the body, which comes from the race category. */
export function LookFields({
  look,
  onChange,
  shorts = null,
}: {
  look: Look
  onChange: (look: Look) => void
  /** Onboarding picks free shorts here; later the shop does that. */
  shorts?: ReactNode
}) {
  const set = (patch: Partial<Look>) => onChange({ ...look, ...patch })
  return (
    <>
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
      {shorts}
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
    </>
  )
}
