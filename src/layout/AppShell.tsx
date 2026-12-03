import { useContext, type MouseEvent } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/authContext'
import { ProfileContext } from '../profile/profileContext'
import { RunnerAvatar } from '../ui/RunnerAvatar'
import { badge, unreadIn, useChat } from '../chat/chatContext'
import { PendingInvite } from '../features/invite/PendingInvite'
import { Logo } from '../ui/Logo'
import { GearIcon, RunnerIcon, StopwatchIcon } from '../ui/icons'
import { COACH_NAV_ITEMS, NAV_ITEMS } from './navItems'

// With hash URLs, a normal href="#main" would change the page, so we move focus by hand.
function skipToContent(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault()
  document.getElementById('main')?.focus()
}

/** Unread count on Messages. Decoration: the link itself is named "Messages, 3 unread". */
function UnreadBadge({ count, corner = false }: { count: number; corner?: boolean }) {
  if (!count) return null
  return (
    <span
      aria-hidden="true"
      className={`min-w-5 rounded-full bg-cta px-1.5 text-center text-xs leading-5 font-bold text-on-cta tabular-nums ${
        corner ? 'absolute -top-2 left-3 ring-2 ring-hero' : ''
      }`}
    >
      {badge(count)}
    </span>
  )
}

/** Round raised button in the app bar (coach switch, settings). */
const ROUND =
  'relative flex size-10 shrink-0 items-center justify-center rounded-full border border-hairline bg-paper text-ink shadow-card transition-colors hover:bg-accent-soft'

/**
 * Layout for every page: the app bar on the bone page, the content (<Outlet />), and on phones
 * a green tab bar at the bottom. `showNav={false}` is for focused flows like onboarding.
 */
export function AppShell({ showNav = true }: { showNav?: boolean }) {
  const { status, account } = useAuth()
  // Optional: the app bar also stands alone (before any data is loaded, and in tests).
  const profile = useContext(ProfileContext)?.profile ?? null
  // The mode is in the address, so refresh and Back just work.
  const coachMode = useLocation().pathname.split('/')[1] === 'coach'
  const items = coachMode ? COACH_NAV_ITEMS : NAV_ITEMS
  const { chats } = useChat()
  const unread = unreadIn(chats, coachMode)
  // News on the other side, so a coach in runner mode doesn't miss a trainee.
  const otherSide = unreadIn(chats, !coachMode)
  const switchLabel = `${coachMode ? 'Switch to runner' : 'Switch to coach'}${
    otherSide ? `, ${badge(otherSide)} unread` : ''
  }`
  const messagesLabel = (label: string) =>
    label === 'Messages' && unread ? `Messages, ${badge(unread)} unread` : undefined
  return (
    <div className="flex min-h-svh flex-col">
      <PendingInvite />
      <a
        href="#main"
        onClick={skipToContent}
        className="sr-only rounded-md bg-accent px-3 py-2 text-on-accent focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50"
      >
        Skip to content
      </a>

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-4 sm:px-8 sm:pt-6">
        <Link
          to={coachMode ? '/coach' : '/home'}
          aria-label="ShortPace home"
          className="shrink-0 rounded-md"
        >
          <Logo sub={coachMode ? 'Coach' : undefined} />
        </Link>

        {showNav ? (
          <nav aria-label="Main" className="hidden lg:block">
            <ul className="flex gap-0.5 rounded-full border border-hairline bg-paper p-1 shadow-card">
              {items.map(({ to, label, Icon }) => (
                <li key={to} className="flex">
                  <NavLink
                    to={to}
                    end={to === '/' || to === '/coach'}
                    aria-label={messagesLabel(label)}
                    className={({ isActive }) =>
                      `inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-accent font-semibold text-on-accent'
                          : 'font-medium text-muted hover:bg-canvas hover:text-ink'
                      }`
                    }
                  >
                    <Icon width={16} height={16} />
                    {label}
                    {label === 'Messages' ? <UnreadBadge count={unread} /> : null}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}

        {/* The name shortens on small phones; the round buttons never do. */}
        <div className="flex min-w-0 items-center gap-2">
          {status === 'out' ? (
            <NavLink
              to="/login"
              className="rounded-md px-2 py-2 text-sm font-semibold whitespace-nowrap text-accent hover:underline"
            >
              Log in
            </NavLink>
          ) : null}
          {status === 'in' ? (
            <NavLink
              to="/login"
              aria-label={`Account: ${account?.nickname ?? 'you'}`}
              className={`${ROUND} overflow-hidden font-display font-bold text-accent lg:hidden`}
            >
              {/* Your runner's head; the first letter until you have a runner. */}
              {profile ? (
                <RunnerAvatar
                  runner={profile.look.runner}
                  level={1}
                  crop="square"
                  size={48}
                  decorative
                />
              ) : (
                (account?.nickname ?? 'A').slice(0, 1).toUpperCase()
              )}
            </NavLink>
          ) : null}
          {status === 'in' ? (
            <NavLink
              to="/login"
              className="hidden max-w-32 min-w-0 truncate rounded-md px-2 py-2 text-sm font-semibold text-accent hover:underline lg:block"
            >
              {account?.nickname ?? 'Account'}
            </NavLink>
          ) : null}
          {account?.isCoach ? (
            <Link
              to={coachMode ? '/' : '/coach'}
              aria-label={switchLabel}
              title={switchLabel}
              className={ROUND}
            >
              {coachMode ? (
                <RunnerIcon width={20} height={20} />
              ) : (
                <StopwatchIcon width={20} height={20} />
              )}
              {otherSide ? (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 size-2 rounded-full bg-highlight ring-2 ring-paper"
                />
              ) : null}
            </Link>
          ) : null}
          {/* Settings is always reachable, even during onboarding (e.g. to import a backup). */}
          <NavLink
            to="/settings"
            aria-label="Settings"
            title="Settings"
            className={({ isActive }) => `${ROUND} ${isActive ? 'bg-accent-soft' : ''}`}
          >
            <GearIcon width={18} height={18} />
          </NavLink>
        </div>
      </header>

      <main
        id="main"
        tabIndex={-1}
        className={`mx-auto w-full max-w-6xl flex-1 px-4 pt-6 text-ink outline-none sm:px-8 sm:pt-8 lg:pb-12 ${showNav ? 'pb-28' : 'pb-12'}`}
      >
        <Outlet />
      </main>

      {/* Phones: thumb-friendly green tab bar at the bottom. Hidden from md (768px) up. */}
      {showNav ? (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-10 rounded-t-xl bg-hero pb-[env(safe-area-inset-bottom)] shadow-hero lg:hidden"
        >
          <ul className="mx-auto grid max-w-md grid-cols-4 px-2 py-1.5">
            {items.map(({ to, label, Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === '/' || to === '/coach'}
                  aria-label={messagesLabel(label)}
                  className={({ isActive }) =>
                    // Active tab: a filled pill with Bone text (shape, not only colour).
                    `mx-auto flex min-h-13 max-w-22 flex-col items-center justify-center gap-0.5 rounded-lg text-xs transition-colors ${
                      isActive
                        ? 'bg-hero-raised font-bold text-on-hero'
                        : 'font-medium text-on-hero-muted hover:text-on-hero'
                    }`
                  }
                >
                  <span className="relative">
                    <Icon width={22} height={22} />
                    {label === 'Messages' ? <UnreadBadge count={unread} corner /> : null}
                  </span>
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </div>
  )
}
