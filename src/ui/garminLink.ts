/**
 * Where "your Garmin activities" should point. Only the website has Export CSV, but on a phone the
 * plain link opens the Garmin Connect app instead.
 */
export const GARMIN_ACTIVITIES = 'https://connect.garmin.com/modern/activities'

export type Platform = 'android' | 'ios' | 'desktop'

export function platformOf(userAgent: string, touchPoints = 0): Platform {
  if (/Android/i.test(userAgent)) return 'android'
  // An iPad introduces itself as a Mac; only the touch screen gives it away.
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1))
    return 'ios'
  return 'desktop'
}

export function garminHref(platform: Platform): string {
  // Android: ask for the page in Chrome by name, so the Garmin app is not offered the link.
  // Without Chrome the browser follows the fallback address.
  if (platform === 'android') {
    const page = GARMIN_ACTIVITIES.replace('https://', '')
    const fallback = encodeURIComponent(GARMIN_ACTIVITIES)
    return `intent://${page}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${fallback};end`
  }
  // iPhone: the app claims the activities address but not the front page.
  if (platform === 'ios') return 'https://connect.garmin.com/'
  return GARMIN_ACTIVITIES
}
