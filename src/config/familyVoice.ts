// Each runner belongs to one of 4 families, and each family has its own lines for three moments.
// PLACEHOLDER copy: read all of it before release. Rules: no "!", no real brands, no medical
// claims, no jokes about pace or weight. Safety and coach texts never change by family.

export const FAMILIES = [
  { id: 'trail', name: 'Trail' },
  { id: 'road', name: 'Road' },
  { id: 'gym', name: 'Gym' },
  { id: 'fun', name: 'Fun' },
] as const
export type FamilyId = (typeof FAMILIES)[number]['id']

/** Level up, a run that earned something, and a Dashboard range with no runs. */
export const MOMENTS = ['levelUp', 'afterRun', 'emptyRange'] as const
export type Moment = (typeof MOMENTS)[number]

export const FAMILY_LINES: Record<FamilyId, Record<Moment, readonly string[]>> = {
  trail: {
    levelUp: [
      'Snip. Less fabric for the brambles to grab.',
      'Snip. The hills noticed.',
      'Snip. Shorter shorts, longer trails.',
    ],
    afterRun: [
      'Mud counts as a souvenir.',
      'Another trail in the legs.',
      'The forest says thanks for visiting.',
    ],
    emptyRange: [
      'The trails are quiet. Go make some noise.',
      'No runs here. The hills are still waiting.',
      'Nothing in this range. The trail will still be muddy when you’re back.',
    ],
  },
  road: {
    levelUp: [
      'Snip. Lighter shorts, faster splits.',
      'Snip. That one goes in the logbook.',
      'Snip. Training plan: working.',
    ],
    afterRun: [
      'Another one in the logbook.',
      'Consistency is the whole secret.',
      'Kilometres in the bank.',
    ],
    emptyRange: [
      'No runs here. The road isn’t going anywhere.',
      'Nothing in this range. Your next run starts the next block.',
      'An empty page. The logbook likes company.',
    ],
  },
  gym: {
    levelUp: [
      'Snip. Leg day pays off.',
      'Snip. New personal best in shortness.',
      'Snip. Strong legs, short shorts.',
    ],
    afterRun: [
      'Cardio done. Don’t tell the bench.',
      'Engine built. Reps logged.',
      'That counts as a set.',
    ],
    emptyRange: [
      'Nothing here. Even rest days need a sequel.',
      'No runs in this range. The legs are rested.',
      'Empty range. Time to add a running set.',
    ],
  },
  fun: {
    levelUp: [
      'Snip. Fashion and fitness, finally.',
      'Snip. Your shorts just got shorter.',
      'Snip. Worth a photo.',
    ],
    afterRun: [
      'That counts, and it was fun.',
      'Out the door is the hardest part. Done.',
      'Good run. Story earned.',
    ],
    emptyRange: [
      'Nothing in this range. Your next run starts the story.',
      'No runs here yet. Any pace is a good pace.',
      'Quiet in here. Bring a friend next time.',
    ],
  },
}
