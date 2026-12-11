import { useContext, type MouseEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useSearchParams } from 'react-router'
import { useAuth } from '../auth/authContext'
import { ProfileContext } from '../profile/profileContext'
import { RunnerAvatar } from '../ui/RunnerAvatar'
import { badge, unreadIn, useChat } from '../chat/chatContext'
import { PendingInvite } from '../features/invite/PendingInvite'
import { RunnerSwitch } from '../features/coach/RunnerSwitch'
import { runnerPath, useChosenRunner } from '../features/coach/useChosenRunner'
import { Logo } from '../ui/Logo'
import { parseRange } from '../domain/range'
import { RangeButton } from '../features/dashboard/RangeButton'
import { GearIcon, ShopIcon } from '../ui/icons'
import { navItemsFor, type NavItem } from './navItems'

// With hash URLs, a normal href="#main" would change the page, so we move focus by hand.
function skipToContent(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault()
  document.getElementById('main')?.focus()
}

/** Unread count on Messages. Decoration: the link itself is named "Messages, 3 unread". */
function UnreadBadge({
  count,
  corner = false,
  onCta = false,
}: {
  count: number
  corner?: boolean
  /** On the vermilion switch the badge turns around, so it stays visible. */
  onCta?: boolean
}) {
  if (!count) return null
  return (
    <span
      aria-hidden="true"
      className={`min-w-5 rounded-full px-1.5 text-center text-xs leading-5 font-bold tabular-nums ${
        onCta ? 'bg-on-cta text-cta' : 'bg-cta text-on-cta'
      } ${corner ? 'absolute -top-2 left-3 ring-2 ring-hero' : ''}`}
    >
      {badge(count)}
    </span>
  )
}

/** Round raised button in the app bar (your runner, settings). */
const ROUND =
  'relative flex size-10 shrink-0 items-center justify-center rounded-full border border-hairline bg-paper text-ink shadow-card transition-colors hover:bg-accent-soft'

/**
 * Layout for every page: the app bar on the bone page, the content (<Outlet />), and on phones
 * a green tab bar at the bottom. `showNav={false}` is for focused flows like onboarding.
 */
export function AppShell({ showNav = true }: { showNav?: boolean }) {
  const { status, account } = useAuth()
  // The privacy notice and terms exist only where there are accounts.
  const accountsExist = status !== 'unavailable'
  // Optional: the app bar also stands alone (before any data is loaded, and in tests).
  const profile = useContext(ProfileContext)?.profile ?? null
  // The mode is in the address, so refresh and Back just work.
  const { pathname } = useLocation()
  const coachMode = pathname.split('/')[1] === 'coach'
  // Below desktop width the dashboard's time range lives up here, in the address like always.
  const [params, setParams] = useSearchParams()
  const ownDashboard = pathname === '/' && profile !== null && status !== 'out'
  const hasRange = ownDashboard || pathname.startsWith('/coach/runner/')
  const { chats } = useChat()
  const chosen = useChosenRunner(coachMode && account?.isCoach === true)
  const { runnerId, section } = chosen
  const items = navItemsFor(
    coachMode,
    account?.isCoach === true,
    status !== 'unavailable',
    runnerId
      ? {
          Dashboard: runnerPath('dashboard', runnerId, chats),
          Plan: runnerPath('plan', runnerId, chats),
          Messages: runnerPath('messages', runnerId, chats),
        }
      : undefined,
  )
  // With a runner chosen the Messages tab is their chat, so it counts only theirs.
  const unread = runnerId
    ? unreadIn(chats?.filter((c) => c.otherId === runnerId) ?? null, true)
    : unreadIn(chats, coachMode)
  // News on the other side, so a coach in runner mode doesn't miss a trainee.
  const otherSide = unreadIn(chats, !coachMode)
  /** Read aloud: the unread count travels with Messages, and the other side's with the switch. */
  const ariaLabel = ({ label, switch: isSwitch }: NavItem) =>
    isSwitch
      ? `${coachMode ? 'My stats, switch to runner' : 'Coach, switch to coach mode'}${
          otherSide ? `, ${badge(otherSide)} unread` : ''
        }`
      : label === 'Messages' && unread
        ? `Messages, ${badge(unread)} unread`
        : undefined
  const countOf = ({ label, switch: isSwitch }: NavItem) =>
    isSwitch ? otherSide : label === 'Messages' ? unread : 0
  // Coach mode has its own app bar: whose pages these are, and the two other sections.
  const coachBar = coachMode && showNav && account?.isCoach === true
  const here = section
    ? { dashboard: 'Dashboard', plan: 'Plan', messages: 'Messages' }[section]
    : null
  const range = hasRange ? (
    <RangeButton
      value={parseRange(params.get('range'))}
      onChange={(id) =>
        setParams(
          (p) => {
            p.set('range', id)
            return p
          },
          { replace: true },
        )
      }
    />
  ) : null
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

      {coachBar ? (
        <header className="sticky top-0 z-20 bg-canvas/90 backdrop-blur">
          <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
            <RunnerSwitch chosen={chosen} />
            <div className="flex shrink-0 items-center gap-2">
              {range}
              {items
                .filter((i) => !i.switch && i.label !== here)
                .map((i) => (
                  <Link
                    key={i.label}
                    to={i.to}
                    aria-label={`Go to ${i.label.toLowerCase()}${
                      i.label === 'Messages' && unread ? `, ${badge(unread)} unread` : ''
                    }`}
                    title={i.label}
                    className={ROUND}
                  >
                    <span className="relative">
                      <i.Icon width={18} height={18} />
                      <UnreadBadge count={countOf(i)} corner />
                    </span>
                  </Link>
                ))}
              {/* Phones and tablets switch back in the bottom tabs; desktops have none. */}
              {items
                .filter((i) => i.switch)
                .map((i) => (
                  <Link
                    key={i.label}
                    to={i.to}
                    aria-label={ariaLabel(i)}
                    className="ml-1 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-cta px-4 text-sm font-semibold text-on-cta shadow-cta hover:bg-cta-hover max-lg:hidden"
                  >
                    <i.Icon width={16} height={16} />
                    {i.label}
                    <UnreadBadge count={countOf(i)} onCta />
                  </Link>
                ))}
            </div>
          </div>
        </header>
      ) : (
        <header
          className={`mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-4 sm:px-8 sm:pt-6 ${
            // Your own dashboard has no title row, so the bar with the range is what stays.
            ownDashboard
              ? 'max-lg:sticky max-lg:top-0 max-lg:z-20 max-lg:bg-canvas/90 max-lg:pb-2 max-lg:backdrop-blur'
              : ''
          }`}
        >
          <Link
            to={status === 'out' ? '/login' : coachMode ? '/coach' : '/'}
            aria-label="ShortPace home"
            className="shrink-0 rounded-md"
          >
            <Logo sub={coachMode ? 'Coach' : undefined} />
          </Link>

          {showNav ? (
            <nav aria-label="Main" className="hidden lg:block">
              <ul className="flex gap-0.5 rounded-full border border-hairline bg-paper p-1 shadow-card">
                {items.map((item) => (
                  <li key={item.to} className={`flex ${item.switch ? 'ml-1' : ''}`}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/' || item.to === '/coach'}
                      aria-label={ariaLabel(item)}
                      className={({ isActive }) =>
                        `inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm whitespace-nowrap transition-colors ${
                          item.switch
                            ? 'bg-cta font-semibold text-on-cta shadow-cta hover:bg-cta-hover'
                            : isActive
                              ? 'bg-accent font-semibold text-on-accent'
                              : 'font-medium text-muted hover:bg-canvas hover:text-ink'
                        }`
                      }
                    >
                      <item.Icon width={16} height={16} />
                      {item.label}
                      <UnreadBadge count={countOf(item)} onCta={item.switch} />
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}

          <div className="flex min-w-0 items-center gap-2">
            {/* Logged out: the other way in. On Log in that's a new account, anywhere else Log in. */}
            {status === 'out' ? (
              <NavLink
                to={pathname === '/login' ? '/onboarding' : '/login'}
                className="rounded-md px-2 py-2 text-sm font-semibold whitespace-nowrap text-accent hover:underline"
              >
                {pathname === '/login' ? 'New account' : 'Log in'}
              </NavLink>
            ) : null}
            {/* Your runner opens Home, logged in or not. */}
            {status === 'in' || profile ? (
              <NavLink
                to="/home"
                aria-label={`Your runner: ${account?.nickname ?? 'you'}`}
                title="Your runner"
                className={({ isActive }) =>
                  `${ROUND} overflow-hidden font-display font-bold text-accent ${isActive ? 'ring-2 ring-accent' : ''}`
                }
              >
                {/* Your runner's head; the first letter until you have a runner. */}
                {profile ? (
                  <RunnerAvatar
                    runner={profile.look.runner}
                    sex={profile.sex}
                    level={1}
                    crop="square"
                    size={33}
                    decorative
                    className="rounded-full"
                  />
                ) : (
                  (account?.nickname ?? 'A').slice(0, 1).toUpperCase()
                )}
              </NavLink>
            ) : null}
            {range}
            {profile && !coachMode && status !== 'out' ? (
              <NavLink
                to="/shop"
                aria-label="Shop"
                title="Shop"
                className={({ isActive }) =>
                  `${ROUND} max-lg:hidden ${isActive ? 'bg-accent-soft' : ''}`
                }
              >
                <ShopIcon width={18} height={18} />
              </NavLink>
            ) : null}
            {/* Settings is reachable even during onboarding (e.g. to import a backup); logged out
              where accounts exist, it would only lead back to Log in. */}
            {status === 'out' ? null : (
              <NavLink
                to="/settings"
                aria-label="Settings"
                title="Settings"
                className={({ isActive }) => `${ROUND} ${isActive ? 'bg-accent-soft' : ''}`}
              >
                <GearIcon width={18} height={18} />
              </NavLink>
            )}
          </div>
        </header>
      )}

      <main
        id="main"
        tabIndex={-1}
        className={`mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-6 text-ink outline-none sm:px-8 sm:pt-8 lg:pb-12`}
      >
        <Outlet />
      </main>

      {accountsExist ? (
        <footer
          className={`mx-auto w-full max-w-6xl px-4 text-sm text-muted sm:px-8 ${showNav ? 'pb-28 lg:pb-8' : 'pb-8'}`}
        >
          <nav aria-label="About ShortPace" className="flex gap-4">
            <Link to="/privacy" className="inline-flex min-h-11 items-center underline">
              Privacy
            </Link>
            <Link to="/terms" className="inline-flex min-h-11 items-center underline">
              Terms
            </Link>
          </nav>
        </footer>
      ) : null}

      {/* Phones: thumb-friendly green tab bar at the bottom. Hidden from lg (1024px) up. */}
      {showNav ? (
        <div className="fixed inset-x-0 bottom-0 z-10 rounded-t-xl bg-hero pb-[env(safe-area-inset-bottom)] shadow-hero lg:hidden">
          <nav aria-label="Main">
            <ul
              className="mx-auto grid max-w-lg gap-1 px-2 py-1.5"
              style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
            >
              {items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/' || item.to === '/coach'}
                    aria-label={ariaLabel(item)}
                    className={({ isActive }) =>
                      // Active tab: a filled pill with Bone text (shape, not only colour).
                      // The mode switch is always a vermilion pill, so nobody misses it.
                      `mx-auto flex min-h-13 max-w-22 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 text-[11px] whitespace-nowrap transition-colors sm:text-xs ${
                        item.switch
                          ? 'bg-cta font-bold text-on-cta hover:bg-cta-hover'
                          : isActive
                            ? 'bg-hero-raised font-bold text-on-hero'
                            : 'font-medium text-on-hero-muted hover:text-on-hero'
                      }`
                    }
                  >
                    <span className="relative">
                      <item.Icon width={22} height={22} />
                      <UnreadBadge count={countOf(item)} corner onCta={item.switch} />
                    </span>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      ) : null}
    </div>
  )
}
