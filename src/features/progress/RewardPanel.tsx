import type { Achievements } from '../../progress/useAchievements'
import { gains } from '../../progress/useAchievements'
import { PAYING_RUNS } from '../../config/economy'
import { streakText, weekText } from './streakText'
import { Badge } from '../../ui/Badge'
import type { RunnerId } from '../../config/runners'
import { familyLine } from '../../domain/familyVoice'

/**
 * What a run (or an import) earned. `calm`: a warning came with it, so the warning speaks
 * first and nothing is celebrated. `voice`: your runner and the run, for one line in your
 * runner family's voice; never with a warning or on an import.
 */
export function RewardPanel({
  before,
  after,
  calm,
  compact = false,
  voice,
}: {
  before: Achievements
  after: Achievements
  calm: boolean
  compact?: boolean
  voice?: { runner: RunnerId; runId: string }
}) {
  const got = gains(before, after)
  const paid = got.xp > 0 || got.coins > 0
  const next = after.progress.next
  const met = next?.requirements.filter((r) => r.met).length ?? 0
  return (
    <section
      aria-label="What this earned"
      className={`flex flex-col gap-2 rounded-xl p-5 ${calm ? 'border border-line bg-surface' : 'bg-accent-soft'}`}
    >
      {paid ? (
        <p
          className={`font-display text-3xl font-extrabold tracking-tight tabular-nums ${calm || compact ? '' : 'motion-safe:animate-drop'}`}
        >
          +{got.xp} XP · +{got.coins} coins
        </p>
      ) : compact ? (
        <p>These runs count in your statistics. Only runs since you started earn XP and coins.</p>
      ) : (
        <p>
          This run counts in your statistics. Only runs of at least {PAYING_RUNS.minKm} km since you
          started earn XP and coins, the first {PAYING_RUNS.perDay} of each day.
        </p>
      )}
      {paid && voice && !calm && !compact ? (
        <p className="font-semibold">{familyLine(voice.runner, 'afterRun', voice.runId)}</p>
      ) : null}
      {got.levelUp ? <p className="font-semibold">Level up: {got.levelUp.name}</p> : null}
      {got.badges.length ? (
        <ul aria-label="New badges" className="flex flex-wrap gap-2">
          {got.badges.map((b) => (
            <li key={b.id}>
              <Badge tone="solid">New badge: {b.name}</Badge>
            </li>
          ))}
        </ul>
      ) : null}
      {compact ? null : (
        <>
          <p className="text-sm">
            {streakText(after.week)}. {weekText(after.week)}.
          </p>
          {next ? (
            <p className="text-sm text-muted">
              Next level, {next.rung.name}: {met} of {next.requirements.length} done.
            </p>
          ) : null}
        </>
      )}
    </section>
  )
}
