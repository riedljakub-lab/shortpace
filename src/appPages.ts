// The first download holds what you open every day (log in, log a run, plan, messages). The pages
// below are fetched when first opened.
import { later } from './layout/later'

const coach = () => import('./features/coach/pages')

// With the chart library, the largest part of the app.
export const DashboardPage = later(() => import('./features/dashboard/DashboardPage'), 'default')
export const CoachRunnerPage = later(() => import('./features/coach/CoachRunnerPage'), 'default')

export const CoachDashboardPage = later(coach, 'CoachDashboardPage')
export const TraineePlanPage = later(coach, 'TraineePlanPage')
export const TraineesPage = later(coach, 'TraineesPage')
export const TemplatesPage = later(coach, 'TemplatesPage')
export const HomePage = later(() => import('./pages/HomePage'), 'HomePage')
export const ImportPage = later(() => import('./features/import/ImportPage'), 'ImportPage')
export const InvitePage = later(() => import('./features/invite/InvitePage'), 'InvitePage')
export const OnboardingPage = later(
  () => import('./features/onboarding/OnboardingPage'),
  'OnboardingPage',
)
export const PrivacyPage = later(() => import('./features/legal/PrivacyPage'), 'PrivacyPage')
export const ProfilePage = later(() => import('./features/profile/ProfilePage'), 'ProfilePage')
export const ResetPage = later(() => import('./features/auth/ResetPage'), 'ResetPage')
export const SettingsPage = later(() => import('./features/settings/SettingsPage'), 'SettingsPage')
export const ShopPage = later(() => import('./features/shop/ShopPage'), 'ShopPage')
export const TermsPage = later(() => import('./features/legal/TermsPage'), 'TermsPage')

/** Every page at once: for tests, which don't wait for downloads. */
export const fetchAllPages = () =>
  Promise.all(
    [
      DashboardPage,
      CoachRunnerPage,
      CoachDashboardPage,
      TraineePlanPage,
      TraineesPage,
      TemplatesPage,
      HomePage,
      ImportPage,
      InvitePage,
      OnboardingPage,
      PrivacyPage,
      ProfilePage,
      ResetPage,
      SettingsPage,
      ShopPage,
      TermsPage,
    ].map((page) => page.fetch()),
  )
