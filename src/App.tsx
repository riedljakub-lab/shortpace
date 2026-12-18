import { Suspense, useEffect, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import {
  CoachDashboardPage,
  CoachRunnerPage,
  DashboardPage,
  HomePage,
  ImportPage,
  InvitePage,
  OnboardingPage,
  PrivacyPage,
  ProfilePage,
  ResetPage,
  SettingsPage,
  ShopPage,
  TemplatesPage,
  TermsPage,
  TraineePlanPage,
  TraineesPage,
} from './appPages'
import { useAuth } from './auth/authContext'
import { AuthProvider } from './auth/AuthProvider'
import { RequireLogin } from './auth/RequireLogin'
import { LoginPage } from './features/auth/LoginPage'
import { AccountsOnly } from './features/legal/AccountsOnly'
import { RecoveryRedirect } from './features/auth/RecoveryRedirect'
import { DataGate } from './data/DataGate'
import { CoachOnly } from './features/coach/CoachOnly'
import { ChatPage } from './features/messages/ChatPage'
import { LogPage } from './features/log/LogPage'
import { MessagesPage } from './features/messages/MessagesPage'
import { PlanPage } from './features/plan/PlanPage'
import { AppShell } from './layout/AppShell'
import { useProfile } from './profile/profileContext'
import { PlaceholderPage } from './pages/PlaceholderPage'

const charts = (page: ReactNode) => (
  <Suspense fallback={<p className="text-muted">Loading charts…</p>}>{page}</Suspense>
)

/** The first page's code is fetched while your data is, not after it. */
function FetchStartPage() {
  const { status } = useAuth()
  useEffect(() => {
    if (status !== 'in') return
    const path = window.location.hash.slice(1).split('?')[0] || '/'
    const page =
      path === '/' ? DashboardPage : path.startsWith('/coach') ? CoachDashboardPage : null
    void page?.fetch().catch(() => undefined) // the page itself asks again, and says so
  }, [status])
  return null
}

/** No profile yet: straight to onboarding, without waiting for the chart library. */
function StartPage() {
  const { profile } = useProfile()
  return profile ? charts(<DashboardPage />) : <Navigate to="/onboarding" replace />
}

/** An old address that moved: keeps `?range=…` and the like, so old bookmarks still work. */
function RedirectKeepingQuery({ to }: { to: string }) {
  const { search } = useLocation()
  return <Navigate to={{ pathname: to, search }} replace />
}

// HashRouter: URLs look like /shortpace/#/log. GitHub Pages can't serve /shortpace/log
// directly on refresh, but the part after # never reaches the server, so it always works.
export default function App() {
  return (
    <AuthProvider>
      <FetchStartPage />
      <DataGate>
        <HashRouter>
          <RecoveryRedirect />
          <Routes>
            {/* Onboarding: focused flow without the main navigation. */}
            <Route element={<AppShell showNav={false} />}>
              <Route path="onboarding" element={<OnboardingPage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="reset" element={<ResetPage />} />
              <Route
                path="privacy"
                element={
                  <AccountsOnly>
                    <PrivacyPage />
                  </AccountsOnly>
                }
              />
              <Route
                path="terms"
                element={
                  <AccountsOnly>
                    <TermsPage />
                  </AccountsOnly>
                }
              />
              <Route path="invite" element={<InvitePage />} />
              <Route path="invite/:code" element={<InvitePage />} />
            </Route>
            {/* The app itself: logged out, it sends you to Log in (when accounts exist). */}
            <Route element={<RequireLogin />}>
              <Route element={<AppShell />}>
                <Route index element={<StartPage />} />
                <Route path="home" element={<HomePage />} />
                <Route path="plan" element={<PlanPage />} />
                {/* The old address of the dashboard. */}
                <Route path="dashboard" element={<RedirectKeepingQuery to="/" />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="messages/:chatId" element={<ChatPage />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="log" element={<LogPage />} />
                <Route path="import" element={<ImportPage />} />
                <Route path="coach" element={<CoachOnly />}>
                  <Route index element={<CoachDashboardPage />} />
                  <Route path="runner/:traineeId" element={charts(<CoachRunnerPage />)} />
                  <Route path="plan" element={<TraineesPage />} />
                  <Route path="plan/:traineeId" element={<TraineePlanPage />} />
                  <Route path="templates" element={<TemplatesPage />} />
                  <Route path="messages" element={<MessagesPage asCoach />} />
                  <Route path="messages/:chatId" element={<ChatPage asCoach />} />
                  {/* Old addresses: the trainees list and dashboard are one page now. */}
                  <Route path="dashboard" element={<Navigate to="/coach" replace />} />
                  <Route path="trainees" element={<Navigate to="/coach" replace />} />
                </Route>
                <Route path="settings" element={<SettingsPage />} />
                <Route path="shop" element={<ShopPage />} />
                <Route path="*" element={<PlaceholderPage title="Page not found" />} />
              </Route>
            </Route>
          </Routes>
        </HashRouter>
      </DataGate>
    </AuthProvider>
  )
}
