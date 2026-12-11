// What the Log says about your pace next to your goal. One line per session and side of the goal.
// Easy runs are meant to be slower than goal pace; fast sessions average in their recoveries.
import type { LabelId } from './runTypes'

/** Within this many seconds per km of the goal counts as "on goal". */
export const ON_GOAL_SEC = 5

export const PACE_QUIPS: Record<LabelId, { faster: string; onGoal: string; slower: string }> = {
  zone2: {
    faster: 'Zone 2 at goal pace? Easy, tiger. Your heart would like a word.',
    onGoal: 'Goal pace on an easy day. Easy days should feel boringly easy.',
    slower: 'Nice and slow, just how Zone 2 likes it.',
  },
  long: {
    faster: 'A long run faster than goal pace. Save some of that for race day.',
    onGoal: 'Long and at goal pace. Bold. Maybe keep that for the race.',
    slower: 'Steady kilometres in the bank. Long runs are about time on your feet.',
  },
  intervals: {
    faster: 'Faster than goal, recoveries included. The shorts are working.',
    onGoal: 'Right on goal, recoveries included. Tidy work.',
    slower: 'The jogs between reps pull the average down. The reps are what count.',
  },
  hills: {
    faster: 'Faster than goal with hills in it? Show-off.',
    onGoal: 'Goal pace up and down hills. The flat will feel like cheating.',
    slower: 'Hills slow every watch down. Your legs know what you did.',
  },
  sprints: {
    faster: 'Faster than goal, rests and all. Somebody had their coffee.',
    onGoal: 'Right on goal, rests included. Sharp.',
    slower: 'The rests between sprints pull the average down. Legs still burning? Good.',
  },
  race: {
    faster: 'Faster than goal pace in a race. Time to set a tougher goal?',
    onGoal: 'Raced right at goal pace. That is the plan working.',
    slower: 'Some seconds still to find. The next race is where they are.',
  },
}
