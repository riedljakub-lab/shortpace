import { useEffect, useState } from 'react'
import { useData } from '../../data/dataContext'
import type { RunnerId } from '../../config/runners'
import { LevelUpMoment } from './LevelUpMoment'

/**
 * Shows the level-up moment once for each new level.
 * First visit: remembers the current level quietly (nothing to celebrate yet).
 * Level went down (regress): remembers quietly too, so coming back up is celebrated again.
 */
export function LevelUpGate({
  level,
  runner,
  sex,
}: {
  level: number
  runner?: RunnerId
  sex?: string
}) {
  const { source } = useData()
  const [lastSeen, setLastSeen] = useState(() => source.lastSeenLevel())

  useEffect(() => {
    if (lastSeen === null || level < lastSeen) source.setLastSeenLevel(level)
  }, [source, lastSeen, level])

  if (lastSeen === null || level <= lastSeen) return null

  return (
    <LevelUpMoment
      from={lastSeen}
      to={level}
      runner={runner}
      sex={sex}
      onDone={() => {
        source.setLastSeenLevel(level)
        setLastSeen(level)
      }}
    />
  )
}
