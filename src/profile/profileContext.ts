import { createContext, useContext } from 'react'
import type { Saved } from '../data/dataSource'
import type { Profile } from '../domain/types'

export interface ProfileContextValue {
  /** null until onboarding is finished. */
  profile: Profile | null
  /** False (now or later) if it could not be saved. */
  saveProfile: (profile: Profile) => Saved
  deleteProfile: () => void
}

export const ProfileContext = createContext<ProfileContextValue | null>(null)

export function useProfile(): ProfileContextValue {
  const value = useContext(ProfileContext)
  if (!value) throw new Error('useProfile must be used inside <ProfileProvider>')
  return value
}
