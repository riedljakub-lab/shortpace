import { garminHref, platformOf } from './garminLink'

/** How to get the CSV file, with a link that stays on Garmin's website. */
export function GarminExport() {
  const platform = platformOf(navigator.userAgent, navigator.maxTouchPoints)
  return (
    <>
      <a
        href={garminHref(platform)}
        // A new tab for ordinary links; an Android intent would leave an empty one behind.
        target={platform === 'android' ? undefined : '_blank'}
        rel="noreferrer"
        className="font-semibold text-accent underline"
      >
        Open your activities on the Garmin website
      </a>
      {platform === 'ios' ? ', go to Activities, then All Activities,' : ''} and press Export CSV,
      top right.
      {platform === 'desktop' ? '' : ' No button? Turn on “Desktop site” in your browser’s menu.'}
    </>
  )
}
