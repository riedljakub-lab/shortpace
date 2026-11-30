import type { MouseEvent } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/authContext'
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

/** Red number on Messages. Decoration: the link itself is named "Messages, 3 unread". */
function UnreadBadge({ count, corner = false }: { count: number; corner?: boolean }) {
  if (!count) return null
  return (
    <span
      aria-hidden="true"
      className={`rounded-full bg-cta px-1.5 text-xs font-bold text-on-cta ${
        corner ? 'absolute -top-2 left-3' : 'ml-1.5'
      }`}
    >
      {badge(count)}
    </span>
  )
}

/**
 * Layout for every page: green header, the content on a Bone sheet (<Outlet />), and the
 * green mobile bottom nav. `showNav={false}` is for focused flows like onboarding.
 */
export function AppShell({ showNav = true }: { showNav?: boolean }) {
  const { status, account } = useAuth()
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

      <header className="text-on-page">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3 sm:gap-4">
          <Link
            to={coachMode ? '/coach' : '/home'}
            aria-label="ShortPace home"
            className="shrink-0 rounded-md"
          >
            <Logo />
          </Link>

          {showNav ? (
            <nav aria-label="Main" className="hidden md:block">
              <ul className="flex gap-1">
                {items.map(({ to, label }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={to === '/' || to === '/coach'}
                      aria-label={
                        label === 'Messages' && unread
                          ? `Messages, ${badge(unread)} unread`
                          : undefined
                      }
                      className={({ isActive }) =>
                        `block rounded-md px-3 py-2 text-sm font-medium ${
                          isActive ? 'bg-canvas text-ink' : 'text-on-page-muted hover:text-on-page'
                        }`
                      }
                    >
                      {label}
                      {label === 'Messages' ? <UnreadBadge count={unread} /> : null}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          {/* The name shortens on small phones; the icons never do. */}
          <div className="flex min-w-0 items-center rounded-xl bg-canvas px-1 text-accent">
            {status === 'out' || status === 'in' ? (
              <NavLink
                to="/login"
                className="max-w-32 min-w-0 truncate rounded-lg px-2 py-2 text-sm font-semibold hover:underline"
              >
                {status === 'out' ? 'Log in' : (account?.nickname ?? 'Account')}
              </NavLink>
            ) : null}
            {account?.isCoach ? (
              <Link
                to={coachMode ? '/' : '/coach'}
                aria-label={switchLabel}
                title={switchLabel}
                className="relative flex size-10 shrink-0 items-center justify-center rounded-lg text-highlight hover:bg-accent-soft"
              >
                {coachMode ? (
                  <RunnerIcon width={24} height={24} />
                ) : (
                  <StopwatchIcon width={24} height={24} />
                )}
                {otherSide ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 right-1 size-2.5 rounded-full bg-accent"
                  />
                ) : null}
              </Link>
            ) : null}
            {/* Settings is always reachable, even during onboarding (e.g. to import a backup). */}
            <NavLink
              to="/settings"
              aria-label="Settings"
              title="Settings"
              className={({ isActive }) =>
                `flex size-10 shrink-0 items-center justify-center rounded-lg hover:bg-accent-soft ${
                  isActive ? 'bg-accent-soft' : ''
                }`
              }
            >
              <GearIcon />
            </NavLink>
          </div>
        </div>
      </header>

      {/* The content sits on a Bone sheet on top of the green page. */}
      <div
        className={`mx-auto w-full max-w-5xl flex-1 px-2 sm:px-4 md:pb-8 ${showNav ? 'pb-24' : 'pb-8'}`}
      >
        <main
          id="main"
          tabIndex={-1}
          className="rounded-2xl bg-canvas px-4 py-8 text-ink outline-none sm:px-8"
        >
          <Outlet />
        </main>
      </div>

      {/* Phones: thumb-friendly tab bar at the bottom. Hidden from md (768px) up. */}
      {showNav ? (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 bg-page pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          <ul className="mx-auto grid max-w-md grid-cols-4">
            {items.map(({ to, label, Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === '/' || to === '/coach'}
                  aria-label={
                    label === 'Messages' && unread ? `Messages, ${badge(unread)} unread` : undefined
                  }
                  className={({ isActive }) =>
                    // Active tab: Bone text plus a Bone bar on top (shape, not only color).
                    `flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-[3px] text-xs font-medium ${
                      isActive
                        ? 'border-on-page font-bold text-on-page'
                        : 'border-transparent text-on-page-muted hover:text-on-page'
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
