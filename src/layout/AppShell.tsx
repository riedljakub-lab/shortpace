import type { MouseEvent } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { useAuth } from '../auth/authContext'
import { Logo } from '../ui/Logo'
import { GearIcon } from '../ui/icons'
import { NAV_ITEMS } from './navItems'

// With hash URLs, a normal href="#main" would change the page, so we move focus by hand.
function skipToContent(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault()
  document.getElementById('main')?.focus()
}

/**
 * Layout for every page: green header, the content on a Bone sheet (<Outlet />), and the
 * green mobile bottom nav. `showNav={false}` is for focused flows like onboarding.
 */
export function AppShell({ showNav = true }: { showNav?: boolean }) {
  const { status, account } = useAuth()
  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#main"
        onClick={skipToContent}
        className="sr-only rounded-md bg-accent px-3 py-2 text-on-accent focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50"
      >
        Skip to content
      </a>

      <header className="text-on-page">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/home" aria-label="ShortPace home" className="rounded-md">
            <Logo />
          </Link>

          {showNav ? (
            <nav aria-label="Main" className="hidden md:block">
              <ul className="flex gap-1">
                {NAV_ITEMS.map(({ to, label }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={to === '/'}
                      className={({ isActive }) =>
                        `block rounded-md px-3 py-2 text-sm font-medium ${
                          isActive ? 'bg-canvas text-ink' : 'text-on-page-muted hover:text-on-page'
                        }`
                      }
                    >
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          <div className="flex items-center gap-2">
            {status === 'out' || status === 'in' ? (
              <NavLink
                to="/login"
                className="max-w-32 truncate rounded-md px-2 py-2 text-sm font-medium text-on-page-muted hover:text-on-page"
              >
                {status === 'out' ? 'Log in' : (account?.nickname ?? 'Account')}
              </NavLink>
            ) : null}
            {/* Settings is always reachable, even during onboarding (e.g. to import a backup). */}
            <NavLink
              to="/settings"
              aria-label="Settings"
              title="Settings"
              className={({ isActive }) =>
                `flex size-10 items-center justify-center rounded-full ${
                  isActive ? 'bg-canvas text-ink' : 'text-on-page-muted hover:text-on-page'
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
            {NAV_ITEMS.map(({ to, label, Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    // Active tab: Bone text plus a Bone bar on top (shape, not only color).
                    `flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-[3px] text-xs font-medium ${
                      isActive
                        ? 'border-on-page font-bold text-on-page'
                        : 'border-transparent text-on-page-muted hover:text-on-page'
                    }`
                  }
                >
                  <Icon width={22} height={22} />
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
