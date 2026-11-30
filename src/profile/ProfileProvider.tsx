import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useData } from '../data/dataContext'
import { afterSave } from '../data/dataSource'
import type { Profile } from '../domain/types'
import { ProfileContext } from './profileContext'

/** Shares the profile with every screen. */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const { source } = useData()
  const [profile, setProfile] = useState<Profile | null>(source.profile)

  const saveProfile = useCallback(
    (next: Profile) => {
      const saved = source.saveProfile(next, profile)
      // A browser keeps it for this visit even if saving failed; an account only if it is saved.
      afterSave(saved, (ok) => {
        if (ok || source.kind === 'browser') setProfile(next)
      })
      return saved
    },
    [source, profile],
  )

  const switchDistance = useCallback(
    async (to: Profile['distanceClass']) => {
      const ok = await (source.bank?.switchDistance(to).catch(() => false) ?? false)
      if (ok) setProfile((p) => p && { ...p, distanceClass: to })
      return ok
    },
    [source],
  )

  const deleteProfile = useCallback(() => {
    if (source.kind === 'account') return
    source.deleteProfile()
    setProfile(null)
  }, [source])

  const value = useMemo(
    () => ({ profile, saveProfile, switchDistance, deleteProfile }),
    [profile, saveProfile, switchDistance, deleteProfile],
  )
  return <ProfileContext value={value}>{children}</ProfileContext>
}
