import { useContext, useEffect } from 'react'
import { useLocation } from 'react-router'
import { useChat } from '../../chat/chatContext'
import type { Chat } from '../../data/chatDesk'
import type { Trainee } from '../../data/coachDesk'
import { DataContext } from '../../data/dataContext'
import { useLoad } from '../../data/useLoad'

const KEY = 'shortpace:coachRunner'

export type CoachSection = 'dashboard' | 'plan' | 'messages'
/** The coach's own pages: no runner. */
type OwnSection = 'templates'

export interface CoachPlace {
  section: CoachSection | OwnSection | null
  /** A runner's page: their id. A squad page: null. Neither (e.g. Settings): undefined. */
  runnerId: string | null | undefined
}

/** What the address says: which part of coach mode, and whose. */
export function coachPlace(pathname: string, chats: Chat[] | null): CoachPlace {
  const [, mode, page, id] = pathname.split('/')
  if (mode !== 'coach') return { section: null, runnerId: undefined }
  if (!page) return { section: 'dashboard', runnerId: null }
  if (page === 'runner') return { section: 'dashboard', runnerId: id || null }
  if (page === 'plan') return { section: 'plan', runnerId: id || null }
  if (page === 'templates') return { section: 'templates', runnerId: null }
  if (page === 'messages') {
    if (!id) return { section: 'messages', runnerId: null }
    const other = chats?.find((c) => c.iAmCoach && c.id === id)?.otherId
    return { section: 'messages', runnerId: other ?? undefined }
  }
  return { section: null, runnerId: undefined }
}

/** Where a runner's part of coach mode lives. */
export function runnerPath(section: CoachSection, runnerId: string, chats: Chat[] | null): string {
  if (section === 'plan') return `/coach/plan/${runnerId}`
  if (section === 'dashboard') return `/coach/runner/${runnerId}`
  const theirs = chats?.filter((c) => c.iAmCoach && c.otherId === runnerId) ?? []
  const chat = theirs.find((c) => c.active) ?? theirs[0]
  return chat ? `/coach/messages/${chat.id}` : '/coach/messages'
}

function remembered(): string | null {
  try {
    return window.sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

/**
 * The runner the coach is working on. Opening one of their pages chooses them, a squad page lets
 * go, and anything else (Settings…) keeps the choice for this tab.
 */
export function useChosenRunner(coachMode: boolean) {
  const { pathname } = useLocation()
  const { chats, failed } = useChat()
  // Optional: the app bar also stands alone (before any data is loaded, and in tests).
  const desk = useContext(DataContext)?.source.coach
  // A new trainee brings a new chat, which loads the list again.
  const count = chats?.filter((c) => c.iAmCoach).length ?? 0
  // Waits for the chats: asking before and again after they came in loaded everyone twice.
  const ready = coachMode && !!desk && (chats !== null || failed)
  const { data: runners } = useLoad<Trainee[]>(`chip:${ready}:${count}`, async () =>
    ready ? desk.trainees() : [],
  )

  const place = coachPlace(pathname, chats)
  const wanted = place.runnerId === undefined ? remembered() : place.runnerId
  useEffect(() => {
    if (place.runnerId === undefined) return
    try {
      if (place.runnerId) window.sessionStorage.setItem(KEY, place.runnerId)
      else window.sessionStorage.removeItem(KEY)
    } catch {
      // Blocked storage only means the choice is forgotten on pages without a runner.
    }
  }, [place.runnerId])

  const runner = runners?.find((r) => r.id === wanted)
  // Until the list is in, trust the address. After that, only your own trainees.
  const unknown = !!runners?.length && !runner
  const runnerId = coachMode && wanted && !unknown ? wanted : null
  const name = runner?.nickname ?? chats?.find((c) => c.otherId === runnerId)?.otherName ?? 'Runner'
  return { runnerId, runner, runners: runners ?? [], name, section: place.section }
}
