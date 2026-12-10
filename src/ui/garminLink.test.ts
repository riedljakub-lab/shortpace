import { describe, expect, it } from 'vitest'
import { GARMIN_ACTIVITIES, garminHref, platformOf } from './garminLink'

const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/140 Mobile Safari'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15'

describe('the link to Garmin', () => {
  it('knows phones from computers, iPad included', () => {
    expect(platformOf(ANDROID)).toBe('android')
    expect(platformOf(IPHONE)).toBe('ios')
    expect(platformOf(MAC, 5)).toBe('ios')
    expect(platformOf(MAC)).toBe('desktop')
  })

  it('goes to the browser, not the Garmin app', () => {
    expect(garminHref('desktop')).toBe(GARMIN_ACTIVITIES)
    expect(garminHref('android')).toMatch(
      /^intent:\/\/connect\.garmin\.com\/modern\/activities#Intent;scheme=https;package=com\.android\.chrome;/,
    )
    expect(garminHref('ios')).toBe('https://connect.garmin.com/')
  })
})
