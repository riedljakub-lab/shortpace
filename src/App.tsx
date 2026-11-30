import { lazy, Suspense } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { LoginPage } from './features/auth/LoginPage'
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
import { PlaceholderPage } from './pages/PlaceholderPage'

// The dashboard (and its chart library) loads only when you open it, keeping the app fast.
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage'))

// HashRouter: URLs look like /shortpace/#/log. GitHub Pages can't serve /shortpace/log
// directly on refresh, but the part after # never reaches the server, so it always works.
export default function App() {
  return (
    <AuthProvider>
      <DataGate>
        <HashRouter>
          <Routes>
            {/* Onboarding: focused flow without the main navigation. */}
            <Route element={<AppShell showNav={false} />}>
              <Route path="onboarding" element={<OnboardingPage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="invite" element={<InvitePage />} />
              <Route path="invite/:code" element={<InvitePage />} />
            </Route>
            <Route element={<AppShell />}>
              <Route index element={<PlanPage />} />
              <Route path="home" element={<HomePage />} />
              {/* The old address of the plan. */}
              <Route path="plan" element={<Navigate to="/" replace />} />
              <Route path="messages" element={<MessagesPage />} />
              <Route path="messages/:chatId" element={<ChatPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="log" element={<LogPage />} />
              <Route path="import" element={<ImportPage />} />
              <Route
                path="dashboard"
                element={
                  <Suspense fallback={<p className="text-muted">Loading charts…</p>}>
                    <DashboardPage />
                  </Suspense>
                }
              />
              <Route path="coach" element={<CoachOnly />}>
                <Route index element={<TraineesPage />} />
                <Route path="plan" element={<TraineesPage title="Whose plan?" />} />
                <Route path="plan/:traineeId" element={<TraineePlanPage />} />
                <Route path="messages" element={<MessagesPage asCoach />} />
                <Route path="messages/:chatId" element={<ChatPage asCoach />} />
                <Route path="dashboard" element={<CoachDashboardPage />} />
              </Route>
              <Route path="settings" element={<SettingsPage />} />
              <Route path="shop" element={<ShopPage />} />
              <Route path="*" element={<PlaceholderPage title="Page not found" />} />
            </Route>
          </Routes>
        </HashRouter>
      </DataGate>
    </AuthProvider>
  )
}
