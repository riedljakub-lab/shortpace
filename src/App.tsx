import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import { useAuth } from './auth/authContext'
import { AuthProvider } from './auth/AuthProvider'
import { RequireLogin } from './auth/RequireLogin'
import { LoginPage } from './features/auth/LoginPage'
import { AccountsOnly } from './features/legal/AccountsOnly'
import { PrivacyPage } from './features/legal/PrivacyPage'
import { TermsPage } from './features/legal/TermsPage'
import { RecoveryRedirect } from './features/auth/RecoveryRedirect'
import { ResetPage } from './features/auth/ResetPage'
import { DataGate } from './data/DataGate'
import { CoachOnly } from './features/coach/CoachOnly'
import { CoachDashboardPage } from './features/coach/CoachDashboardPage'
import { ChatPage } from './features/messages/ChatPage'
import { TraineePlanPage } from './features/coach/TraineePlanPage'
import { TraineesPage } from './features/coach/TraineesPage'
import { ImportPage } from './features/import/ImportPage'
import { InvitePage } from './features/invite/InvitePage'
import { LogPage } from './features/log/LogPage'
import { OnboardingPage } from './features/onboarding/OnboardingPage'
import { MessagesPage } from './features/messages/MessagesPage'
import { ProfilePage } from './features/profile/ProfilePage'
import { PlanPage } from './features/plan/PlanPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { ShopPage } from './features/shop/ShopPage'
import { AppShell } from './layout/AppShell'
import { HomePage } from './pages/HomePage'
import { useProfile } from './profile/profileContext'
import { PlaceholderPage } from './pages/PlaceholderPage'

// The dashboards (and their chart library) load only when opened, keeping the first load small.
const loadDashboard = () => import('./features/dashboard/DashboardPage')
const DashboardPage = lazy(loadDashboard)
const CoachRunnerPage = lazy(() => import('./features/coach/CoachRunnerPage'))
const charts = (page: ReactNode) => (
  <Suspense fallback={<p className="text-muted">Loading charts…</p>}>{page}</Suspense>
)

/** Your start page's code (with the charts) is fetched while your data is, not after it. */
function FetchStartPage() {
  const { status } = useAuth()
  useEffect(() => {
    if (status !== 'in' || !/^(#\/?(\?.*)?)?$/.test(window.location.hash)) return
    void loadDashboard().catch(() => undefined) // the page itself asks again, and says so
  }, [status])
  return null
}

/** An old address that moved: keeps `?range=…` and the like, so old bookmarks still work. */
function RedirectKeepingQuery({ to }: { to: string }) {
  const { search } = useLocation()
  return <Navigate to={{ pathname: to, search }} replace />
}

/** No profile yet: straight to onboarding, without waiting for the chart library. */
function StartPage() {
  const { profile } = useProfile()
  return profile ? charts(<DashboardPage />) : <Navigate to="/onboarding" replace />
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
