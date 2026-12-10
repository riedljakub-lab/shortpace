import { useState } from 'react'
import { Button } from './Button'
import { isTouch } from './touch'

const GARMIN_ACTIVITIES = 'https://connect.garmin.com/modern/activities'

/**
 * How to get the CSV file. Only Garmin's website has Export CSV. On a phone a tapped link opens the
 * Garmin Connect app instead, so there the address is copied: a pasted address stays in the browser.
 */
export function GarminExport() {
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)

  if (!isTouch()) {
    return (
      <>
        <a
          href={GARMIN_ACTIVITIES}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-accent underline"
        >
          Open your activities on the Garmin website
        </a>{' '}
        and press Export CSV, top right.
      </>
    )
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(GARMIN_ACTIVITIES)
      setCopied('yes')
    } catch {
      setCopied('failed')
    }
  }

  return (
    <>
      Copy this address and paste it into your browser. Tapping a link would open the Garmin app,
      which cannot export.
      <span className="my-2 block text-sm font-semibold break-all select-all">
        {GARMIN_ACTIVITIES}
      </span>
      <Button type="button" variant="secondary" onClick={copy}>
        Copy Garmin address
      </Button>
      <span role="status" className="mt-1 block text-sm">
        {copied === 'yes' ? 'Copied. Now paste it into your browser’s address bar.' : null}
        {copied === 'failed' ? 'Copying didn’t work. Press and hold the address instead.' : null}
      </span>
      <span className="block">
        On that page press Export CSV. No button? Turn on “Desktop site” in your browser’s menu.
      </span>
    </>
  )
}
