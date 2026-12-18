import { Suspense, useContext, type MouseEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useSearchParams } from 'react-router'
import { useAuth } from '../auth/authContext'
import { ProfileContext } from '../profile/profileContext'
import { RunnerAvatar } from '../ui/RunnerAvatar'
import { badge, unreadIn, useChat } from '../chat/chatContext'
import { PendingInvite } from '../features/invite/PendingInvite'
import { runnerPath, useChosenRunner } from '../features/coach/useChosenRunner'
import { Logo } from '../ui/Logo'
import { parseLabels } from '../config/runTypes'
import { parseRange } from '../domain/range'
import { RangeButton } from '../features/dashboard/RangeButton'
import { GearIcon, ShopIcon } from '../ui/icons'
import { navItemsFor, type NavItem } from './navItems'
import { PageBoundary } from './PageBoundary'
import { useOpenAtTop } from './useOpenAtTop'
import { useScrolled } from './useScrolled'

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

/** Round raised button in the app bar (your runner, settings). Looks 36px, taps like 44. */
const ROUND =
  'relative after:absolute after:-inset-1 after:rounded-full flex size-9 shrink-0 items-center justify-center rounded-full border border-hairline bg-paper text-ink shadow-card transition-colors hover:bg-accent-soft'

/** Stays on top while the page scrolls under it. */
const STICKY = 'sticky top-0 z-20 bg-canvas/90 backdrop-blur'

/** The raised button: a diamond that sticks out of the bar. Light green when it's where you are. */
function Diamond({
  Icon,
  on,
  dead,
  className,
}: Pick<NavItem, 'Icon'> & {
  on: boolean
  /** Already there: no press effect. */
  dead?: boolean
  className: string
}) {
  return (
    <span
      data-on={on}
      className={`absolute flex -translate-x-1/2 rotate-45 items-center justify-center rounded-md border border-hairline text-accent shadow-pop transition-[transform,background-color] ${
        on ? 'bg-accent-soft' : 'bg-paper'
      } ${dead ? '' : 'group-hover:scale-105 group-active:scale-90'} ${className}`}
    >
      <Icon width={20} height={20} className="-rotate-45" />
    </span>
  )
}

/** The phone's green bar, with a notch in the middle for the raised button to sit in. */
function NotchedBar() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 flex drop-shadow-[0_-6px_14px_rgba(11,39,30,0.22)]"
    >
      <div className="flex-1 rounded-tl-xl bg-hero" />
      {/* 1px over its neighbours, so no hairline shows between the parts. */}
      <div className="-mx-px flex w-28 flex-col">
        <svg viewBox="0 0 112 40" className="h-10 w-28 shrink-0 fill-hero">
          <path d="M0 0H8C16 0 21 3 27 9L46 28Q56 38 66 28L85 9C91 3 96 0 104 0H112V40H0Z" />
        </svg>
        <div className="-mt-px flex-1 bg-hero" />
      </div>
      <div className="flex-1 rounded-tr-xl bg-hero" />
    </div>
  )
}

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
  useOpenAtTop()
  const scrolled = useScrolled()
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
      : // Already with the squad: the raised button leads on to its plans.
        { Squad: '/coach/plan' },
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
  /** With no runner chosen Dashboard is the squad's too; then Squad is the one lit. */
  const marked = (item: NavItem, isActive: boolean) =>
    isActive && !(item.to === '/coach' && !item.raised)
  /** Squad is lit as long as no runner is chosen, also on the squad's plans and messages. */
  const raisedOn = (isActive: boolean) => (coachMode ? !runnerId : isActive)
  /** Already there: the raised button does nothing, also under a finger or a mouse. */
  const isDead = (item: NavItem) => (item.raised && item.to === pathname) || undefined
  /** On the squad's plans two links lead here; Plan is the one to name. */
  const isHere = (item: NavItem) => (coachMode && item.raised ? 'false' : 'page')
  const countOf = ({ label, switch: isSwitch }: NavItem) =>
    isSwitch ? otherSide : label === 'Messages' ? unread : 0
  // Coach mode has its own app bar: whose pages these are, and the two other sections.
  const coachBar = coachMode && showNav && account?.isCoach === true
  const here = section
    ? { dashboard: 'Dashboard', plan: 'Plan', messages: 'Messages', templates: 'Templates' }[
        section
      ]
    : null
  /** Under your own logo, like Coach | Squad on the other side. */
  const mySub =
    showNav && status === 'in' && account?.nickname ? (
      <>
        My stats <span className="text-highlight">|</span>{' '}
        <span className="font-semibold text-ink">{account.nickname}</span>
      </>
    ) : undefined
  const setParam = (name: string, value: string | null) =>
    setParams(
      (p) => {
        if (value) p.set(name, value)
        else p.delete(name)
        return p
      },
      { replace: true },
    )
  const range = hasRange ? (
    <RangeButton
      value={parseRange(params.get('range'))}
      onChange={(id) => setParam('range', id)}
      sessions={parseLabels(params.get('session'))}
      onSessions={(ids) => setParam('session', ids.join(','))}
    />
  ) : null
  /** Below desktop width the bar gets lower once you scroll. */
  const barPad = `py-3 transition-[padding] ${scrolled ? 'max-lg:py-2' : ''}`
  const desktopNav = (
    <nav aria-label="Main" className="hidden lg:block">
      <ul className="flex gap-0.5 rounded-full border border-hairline bg-paper p-1 shadow-card">
        {items
          .filter((i) => !i.phoneOnly)
          .map((item) => (
            <li key={item.label} className={`flex ${item.switch ? 'ml-1' : ''}`}>
              <NavLink
                to={item.to}
                end={item.to === '/' || item.to === '/coach'}
                aria-label={ariaLabel(item)}
                aria-current={isHere(item)}
                aria-disabled={isDead(item)}
                onClick={isDead(item) ? (e) => e.preventDefault() : undefined}
                className={({ isActive }) =>
                  `inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm whitespace-nowrap transition-colors ${
                    item.raised
                      ? `group relative ml-1 pl-17 aria-disabled:cursor-default ${raisedOn(isActive) ? 'font-semibold text-ink' : 'font-medium text-muted hover:text-ink'}`
                      : item.switch
                        ? 'bg-cta font-semibold text-on-cta shadow-cta hover:bg-cta-hover'
                        : marked(item, isActive)
                          ? 'bg-accent font-semibold text-on-accent'
                          : 'font-medium text-muted hover:bg-canvas hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {item.raised ? (
                      <Diamond
                        Icon={item.Icon}
                        on={raisedOn(isActive)}
                        dead={isDead(item)}
                        className="top-1/2 left-8 size-11 -translate-y-1/2"
                      />
                    ) : (
                      <item.Icon width={16} height={16} />
                    )}
                    {item.label}
                    <UnreadBadge count={countOf(item)} onCta={item.switch} />
                  </>
                )}
              </NavLink>
            </li>
          ))}
      </ul>
    </nav>
  )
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
        <header className={STICKY}>
          <div
            className={`mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 ${barPad} sm:px-8 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-4`}
          >
            {/* Whose pages these are: Coach | Squad, or Coach | the runner's name. The logo is
                home: their dashboard, or the squad's. The Squad button lets go of the runner, then
                leads to everyone's plans. */}
            <Link
              to={runnerId ? runnerPath('dashboard', runnerId, chats) : '/coach'}
              aria-label={`ShortPace home, ${runnerId ? `now with ${chosen.name}` : 'the squad'}`}
              title={runnerId ? `${chosen.name}’s dashboard` : 'Squad'}
              className="min-w-0 rounded-md"
            >
              <Logo
                small={scrolled}
                sub={
                  <>
                    Coach <span className="text-highlight">|</span>{' '}
                    <span className="font-semibold text-ink">
                      {runnerId ? chosen.name : 'Squad'}
                    </span>
                  </>
                }
              />
            </Link>
            {desktopNav}
            <div className="flex shrink-0 justify-end">
              <div className="flex items-center gap-1.5 empty:hidden">
                {range}
                {/* Phones and tablets: the two other sections; desktops have the nav above. */}
                {items
                  .filter((i) => !i.switch && !i.raised && i.label !== here)
                  .map((i) => (
                    <Link
                      key={i.label}
                      to={i.to}
                      aria-label={`Go to ${i.label.toLowerCase()}${
                        i.label === 'Messages' && unread ? `, ${badge(unread)} unread` : ''
                      }`}
                      title={i.label}
                      className={`${ROUND} lg:hidden`}
                    >
                      <i.Icon width={17} height={17} />
                      {/* Grows to the left, so 99+ stays off the edge of the screen. */}
                      {countOf(i) ? (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1.5 -right-0.5 min-w-4 rounded-full bg-cta px-1 text-center text-[10px] leading-4 font-bold text-on-cta tabular-nums ring-2 ring-canvas"
                        >
                          {badge(countOf(i))}
                        </span>
                      ) : null}
                    </Link>
                  ))}
              </div>
            </div>
          </div>
        </header>
      ) : (
        // Phones and tablets: always there. Desktops: only on your dashboard, for the time range.
        <header className={`${STICKY} ${ownDashboard ? '' : 'lg:static'}`}>
          <div
            className={`mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 ${barPad} sm:px-8 lg:gap-4 ${
              showNav ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]' : ''
            }`}
          >
            <Link
              to={status === 'out' ? '/login' : coachMode ? '/coach' : '/'}
              aria-label="ShortPace home"
              className={`rounded-md ${mySub ? 'min-w-0' : 'shrink-0'}`}
            >
              <Logo small={scrolled} sub={coachMode ? 'Coach' : mySub} />
            </Link>

            {showNav ? desktopNav : null}

            <div className="flex min-w-0 items-center gap-1.5 lg:col-start-3 lg:justify-self-end">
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
                    `${ROUND} font-display font-bold text-accent ${isActive ? 'bg-accent-soft' : ''}`
                  }
                >
                  {/* Your runner's head; the first letter until you have a runner. */}
                  {profile ? (
                    <RunnerAvatar
                      runner={profile.look.runner}
                      sex={profile.sex}
                      level={1}
                      crop="square"
                      size={30}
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
          </div>
        </header>
      )}

      <main
        id="main"
        tabIndex={-1}
        className={`mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-6 text-ink outline-none sm:px-8 sm:pt-8 lg:pb-12`}
      >
        <PageBoundary path={pathname}>
          <Suspense fallback={<p className="text-muted">Loading…</p>}>
            <Outlet />
          </Suspense>
        </PageBoundary>
      </main>

      {accountsExist ? (
        <footer
          className={`mx-auto w-full max-w-6xl px-4 text-sm text-muted sm:px-8 ${showNav ? 'pb-32 lg:pb-8' : 'pb-8'}`}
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
        <div className="fixed inset-x-0 bottom-0 z-10 pb-[env(safe-area-inset-bottom)] lg:hidden">
          <NotchedBar />
          <nav aria-label="Main" className="relative">
            <ul
              // Always five places, so the raised one is in the middle under the notch.
              className="mx-auto grid max-w-lg grid-cols-5 gap-1 px-2 py-1.5"
            >
              {items.map((item, i) => (
                // Without Messages (no accounts) the last one takes both places on its side.
                <li key={item.label} className={i === 3 && items.length === 4 ? 'col-span-2' : ''}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/' || item.to === '/coach'}
                    aria-label={ariaLabel(item)}
                    aria-current={isHere(item)}
                    aria-disabled={isDead(item)}
                    onClick={isDead(item) ? (e) => e.preventDefault() : undefined}
                    className={({ isActive }) =>
                      // Active tab: a filled pill with Bone text (shape, not only colour).
                      // The mode switch is always a vermilion pill, so nobody misses it.
                      `mx-auto flex min-h-13 max-w-22 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 text-[11px] whitespace-nowrap transition-colors sm:text-xs ${
                        item.raised
                          ? `group relative justify-end pb-1.5 aria-disabled:cursor-default ${raisedOn(isActive) ? 'font-bold text-on-hero' : 'font-medium text-on-hero-muted'}`
                          : item.switch
                            ? 'bg-cta font-bold text-on-cta hover:bg-cta-hover'
                            : marked(item, isActive)
                              ? 'bg-hero-raised font-bold text-on-hero'
                              : 'font-medium text-on-hero-muted hover:text-on-hero'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {item.raised ? (
                          // Half above the bar: the main thing to do here.
                          <Diamond
                            Icon={item.Icon}
                            on={raisedOn(isActive)}
                            dead={isDead(item)}
                            className="-top-8 left-1/2 size-11"
                          />
                        ) : (
                          <span className="relative">
                            <item.Icon width={22} height={22} />
                            <UnreadBadge count={countOf(item)} corner onCta={item.switch} />
                          </span>
                        )}
                        {item.label}
                      </>
                    )}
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
