import { fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { PROFILE_KEY, PROFILE_VERSION, RUNS_KEY } from '../../storage/storage'
import { SAMPLE_PROFILE, sampleRun } from '../../test/fixtures'

function openLog(runs = [] as ReturnType<typeof sampleRun>[], hash = '#/log') {
  localStorage.setItem(
    PROFILE_KEY,
    JSON.stringify({ version: PROFILE_VERSION, profile: SAMPLE_PROFILE }),
  )
  localStorage.setItem(RUNS_KEY, JSON.stringify({ version: 1, runs }))
  window.location.hash = hash
  render(<App />)
}

const type = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const savedRuns = () => JSON.parse(localStorage.getItem(RUNS_KEY) ?? '{}').runs

describe('Log a run', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it('"Did it" on the plan arrives with date, km and type filled in; you add the time', () => {
    openLog([], '#/log?date=2026-11-20&km=8.5&type=long')
    expect(screen.getByLabelText(/^Other day/)).toHaveValue('2026-11-20')
    expect(screen.getByLabelText('Distance (km)')).toHaveValue('8.5')
    expect(screen.getByRole('radio', { name: /^Long/ })).toBeChecked()
    expect(screen.getByLabelText(/^Time/)).toHaveFocus()
  })

  it('a timed session (no km) starts in Distance', () => {
    openLog([], '#/log?date=2026-11-20&type=easy')
    expect(screen.getByLabelText('Distance (km)')).toHaveFocus()
  })

  it('saves what you finish, and every prefilled value is yours to change', () => {
    openLog([], '#/log?date=2026-11-20&km=8&type=easy')
    type(/^Other day/, '2026-11-20')
    type('Distance (km)', '8.5')
    fireEvent.click(screen.getByRole('radio', { name: /^Long/ }))
    type(/^Time/, '50:00')
    fireEvent.click(screen.getByRole('radio', { name: /^Effort 3 of 5/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
    expect(savedRuns()).toEqual([
      expect.objectContaining({
        date: '2026-11-20',
        distanceKm: 8.5,
        durationSec: 3000,
        type: 'long',
      }),
    ])
  })

  it('saves a run, shows the pace and lists it', () => {
    openLog()
    expect(screen.getByText('No runs yet. Log your first one above.')).toBeInTheDocument()

    type(/^Other day/, '2026-11-20')
    type('Distance (km)', '8,5')
    type(/^Time/, '47:00')
    expect(screen.getByText('5:32 /km')).toBeInTheDocument() // live pace
    // Next to the goal (5:15), without a comment: slow is fine.
    expect(screen.getByText('17 s/km to go')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: /^Long/ }))
    expect(screen.queryByText('Too fast for an easy run.')).not.toBeInTheDocument()
    type(/^Time/, '40:00')
    expect(screen.getByText('Too fast for an easy run.')).toBeInTheDocument()
    type(/^Time/, '47:00')
    fireEvent.click(screen.getByRole('radio', { name: /^Effort 3 of 5/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save run' }))

    expect(screen.getByRole('status')).toHaveTextContent('Saved: 8.5 km in 47:00 (5:32 /km).')
    const list = screen.getByRole('list', { name: 'Your runs' })
    expect(within(list).getByText('5:32 /km')).toBeInTheDocument()
    expect(within(list).getByText('8.5 km')).toBeInTheDocument()
    expect(savedRuns()).toHaveLength(1)
    expect(savedRuns()[0]).toMatchObject({
      distanceKm: 8.5,
      durationSec: 2820,
      type: 'long',
      effort: 6,
    })

    // The form is ready for the next run.
    expect(screen.getByLabelText('Distance (km)')).toHaveValue('')
  })

  it('asks for a note only when you want one, and then for at least five letters', () => {
    openLog()
    type('Distance (km)', '8')
    type(/^Time/, '47:00')
    fireEvent.click(screen.getByRole('radio', { name: /^Effort 3 of 5/ }))
    expect(screen.queryByLabelText('Note')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save with note' }))
    expect(screen.getByLabelText('Note')).toHaveFocus()
    expect(savedRuns()).toEqual([])
    type('Note', ' Ok ')
    fireEvent.click(screen.getByRole('button', { name: 'Save with note' }))
    expect(screen.getByText(/^Write at least 5 letters/)).toBeInTheDocument()
    expect(savedRuns()).toEqual([])
    type('Note', 'Windy')
    fireEvent.click(screen.getByRole('button', { name: 'Save with note' }))
    expect(savedRuns()[0]).toMatchObject({ notes: 'Windy' })
    expect(screen.queryByLabelText('Note')).not.toBeInTheDocument()
  })

  it('can still save without the note it asked for', () => {
    openLog()
    type('Distance (km)', '8')
    type(/^Time/, '47:00')
    fireEvent.click(screen.getByRole('radio', { name: /^Effort 3 of 5/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save with note' }))
    type('Note', 'Hm')
    fireEvent.click(screen.getByRole('button', { name: 'Without a note' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
    expect(savedRuns()).toHaveLength(1)
    expect(savedRuns()[0]).not.toHaveProperty('notes')
  })

  it('explains what is missing and focuses the first problem', () => {
    openLog()
    fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
    expect(screen.getByText('Enter the distance in km, like 8 or 8.5.')).toBeInTheDocument()
    expect(screen.getByLabelText('Distance (km)')).toHaveFocus()
    expect(savedRuns()).toEqual([])
  })

  it('opens the heart rate box when a beat has a problem', () => {
    openLog()
    type('Distance (km)', '5')
    type(/^Time/, '25:00')
    fireEvent.click(screen.getByRole('radio', { name: /^Effort 4 of 5/ }))
    fireEvent.click(screen.getByText('Heart rate (optional)'))
    type(/^Average heart rate/, 'quick')
    fireEvent.click(screen.getByText('Heart rate (optional)')) // close it again
    fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
    expect(screen.getByLabelText(/^Average heart rate/)).toHaveFocus()
  })

  it('nudges distance, time and elevation with − and +, or picks a distance in one click', () => {
    openLog()
    fireEvent.click(screen.getByRole('button', { name: '10' }))
    fireEvent.click(screen.getByRole('button', { name: 'More distance' }))
    expect(screen.getByLabelText('Distance (km)')).toHaveValue('10.1')
    fireEvent.click(screen.getByRole('button', { name: 'More time' }))
    expect(screen.getByLabelText('Time')).toHaveValue('30:00')
    fireEvent.keyDown(screen.getByLabelText('Time'), { key: 'ArrowUp' })
    expect(screen.getByLabelText('Time')).toHaveValue('30:30')
    fireEvent.click(screen.getByRole('button', { name: 'More elevation' }))
    fireEvent.click(screen.getByRole('button', { name: 'Less elevation' }))
    expect(screen.getByLabelText('Elevation (m)')).toHaveValue('')
  })

  it('deletes a run only after confirming', () => {
    openLog([sampleRun({ id: 'keep-me' })])
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    const del = screen.getByRole('button', { name: /^Delete run:/ })

    fireEvent.click(del)
    expect(savedRuns()).toHaveLength(1)

    fireEvent.click(del)
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(savedRuns()).toEqual([])
    expect(screen.getByText('No runs yet. Log your first one above.')).toBeInTheDocument()
  })

  it('points at a wrong elevation, and shows climbing in the list', () => {
    openLog([sampleRun({ elevationGainM: 0 })])
    expect(screen.getByText(/0 m up/)).toBeInTheDocument()
    type(/^Other day/, '2026-11-20')
    type('Distance (km)', '8')
    type(/^Time/, '47:00')
    fireEvent.click(screen.getByRole('radio', { name: /^Effort 3 of 5/ }))
    type('Elevation (m)', 'lots')
    fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
    expect(screen.getByLabelText('Elevation (m)')).toHaveFocus()
    type('Elevation (m)', '120')
    fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
    expect(savedRuns()).toHaveLength(2)
    expect(screen.getByText(/120 m up/)).toBeInTheDocument()
  })

  it('shows intensity live and in the list, and never without beats', () => {
    openLog([sampleRun({ id: 'plain' })])
    expect(screen.queryByText(/Intensity/)).not.toBeInTheDocument()
    type(/^Other day/, '2026-11-20')
    type('Distance (km)', '8')
    type(/^Time/, '47:00')
    fireEvent.click(screen.getByRole('radio', { name: /^Effort 3 of 5/ }))
    type('Average heart rate (bpm)', '150')
    expect(screen.getByText('4 Threshold')).toBeInTheDocument()
    type('Highest heart rate (bpm)', '176')
    expect(screen.getByText('5 Extreme')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
    expect(savedRuns().find((r: { id: string }) => r.id !== 'plain')).toMatchObject({
      maxHeartRate: 176,
    })
    expect(screen.getByText(/Intensity 5 Extreme.*max 176 bpm/)).toBeInTheDocument()
  })

  describe('on a touch screen', () => {
    const original = window.matchMedia
    beforeEach(() => {
      window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia
    })
    afterEach(() => {
      window.matchMedia = original
    })

    it('logs a run with sliders and clock drums, without typing', () => {
      openLog()
      fireEvent.change(screen.getByLabelText('Distance'), { target: { value: '8.5' } })
      fireEvent.click(screen.getByRole('button', { name: 'More distance' }))
      expect(screen.getByLabelText('Distance')).toHaveAttribute('aria-valuetext', '8.6 km')

      const time = screen.getByLabelText('Time')
      expect(time).toHaveAttribute('inputmode', 'none')
      fireEvent.click(time)
      expect(time).toHaveValue('30:00') // where the drums start
      fireEvent.keyDown(screen.getByRole('listbox', { name: 'Minutes' }), { key: 'ArrowDown' })
      expect(time).toHaveValue('31:00')
      type('Time', '47:00')
      fireEvent.click(time)
      expect(time).toHaveValue('47:00') // a time that's there stays

      fireEvent.change(screen.getByLabelText('Elevation'), { target: { value: '120' } })
      fireEvent.click(screen.getByRole('radio', { name: /Effort 3 of 5/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
      expect(savedRuns()[0]).toMatchObject({
        distanceKm: 8.6,
        durationSec: 2820,
        elevationGainM: 120,
      })
    })

    it('picks the distance on km drums or with one tap on a usual distance', () => {
      openLog()
      fireEvent.click(screen.getByRole('button', { name: /^Distance: Not set\. Pick exactly/ }))
      fireEvent.keyDown(screen.getByRole('listbox', { name: 'Km' }), { key: 'ArrowDown' })
      fireEvent.keyDown(screen.getByRole('listbox', { name: 'Tenths' }), { key: 'ArrowDown' })
      expect(screen.getByLabelText('Distance')).toHaveAttribute('aria-valuetext', '1.1 km')
      fireEvent.click(screen.getByRole('button', { name: '10 km' }))
      expect(screen.getByLabelText('Distance')).toHaveAttribute('aria-valuetext', '10 km')
      expect(screen.getByRole('button', { name: '10 km' })).toHaveAttribute('aria-pressed', 'true')
    })

    it('closes the time drums when you tap somewhere else', async () => {
      openLog()
      fireEvent.click(screen.getByLabelText('Time'))
      fireEvent.pointerUp(screen.getByRole('listbox', { name: 'Hours' }))
      fireEvent.pointerUp(screen.getByText('Elevation'))
      await waitFor(() =>
        expect(screen.queryByRole('listbox', { name: 'Hours' })).not.toBeInTheDocument(),
      )
      expect(screen.getByLabelText('Time')).toHaveValue('30:00')
    })

    it('can take the elevation back to not set', () => {
      openLog()
      fireEvent.click(screen.getByRole('button', { name: 'More elevation' }))
      const less = screen.getByRole('button', { name: 'Less elevation' })
      fireEvent.click(less)
      fireEvent.click(less)
      expect(screen.getByLabelText('Elevation')).toHaveAttribute('aria-valuetext', 'Not set')
    })
  })

  describe('the quick form', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(2026, 10, 21, 12)) // Sat 21 Nov 2026
    })
    afterEach(() => vi.useRealTimers())

    it('picks the date with Today, Yesterday or the calendar', () => {
      openLog()
      expect(screen.getByRole('radio', { name: /^Today/ })).toBeChecked()
      fireEvent.click(screen.getByRole('radio', { name: /^Yesterday/ }))
      type('Distance (km)', '5')
      type(/^Time/, '30:00')
      fireEvent.click(screen.getByRole('radio', { name: /^Effort 2 of 5/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
      expect(savedRuns()[0]).toMatchObject({ date: '2026-11-20', effort: 4 })

      type(/^Other day/, '2026-11-12')
      expect(screen.getByLabelText(/^Other day, Thu 12 Nov/)).toBeInTheDocument()
    })

    it('one tap on a label says what the run was', () => {
      openLog()
      fireEvent.click(screen.getByRole('radio', { name: 'Hills' }))
      type('Distance (km)', '7')
      type(/^Time/, '40:00')
      fireEvent.click(screen.getByRole('radio', { name: /^Effort 4 of 5/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
      expect(savedRuns()[0]).toMatchObject({ type: 'fast', focus: 'hills', effort: 8 })
      expect(screen.getByRole('radio', { name: /^Today,.*7 km logged/ })).toBeInTheDocument()
    })

    it('picking a session fills in its usual effort, which you can change', () => {
      openLog()
      const effort = (n: number) =>
        screen.getByRole('radio', { name: new RegExp(`^Effort ${n} of 5`) })
      // The form starts with Zone 2, so with its effort too.
      expect(screen.getByRole('radio', { name: 'Zone 2' })).toBeChecked()
      expect(effort(1)).toBeChecked()
      fireEvent.click(screen.getByRole('radio', { name: 'Race' }))
      expect(effort(5)).toBeChecked()
      fireEvent.click(screen.getByRole('radio', { name: 'Sprints' }))
      expect(effort(4)).toBeChecked()
      fireEvent.click(screen.getByRole('radio', { name: 'Zone 2' }))
      expect(effort(1)).toBeChecked()
      fireEvent.click(effort(2))
      type('Distance (km)', '5')
      type(/^Time/, '30:00')
      fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
      expect(savedRuns()[0]).toMatchObject({ type: 'easy', effort: 4 })
      // And again for the next run.
      expect(effort(1)).toBeChecked()
    })

    it('picks an earlier day from the tiles', () => {
      openLog()
      fireEvent.click(screen.getByRole('radio', { name: /Wed 18 Nov/ }))
      type('Distance (km)', '5')
      type(/^Time/, '30:00')
      fireEvent.click(screen.getByRole('radio', { name: /^Effort 2 of 5/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
      expect(savedRuns()[0]).toMatchObject({ date: '2026-11-18', type: 'easy' })
    })

    it('a run planned with km and time is one tap on Done', () => {
      openLog(
        [],
        '#/log?date=2026-11-20&km=6.5&min=45&type=fast&focus=hills&title=Hills&coach=1&note=10+x+1+min',
      )
      const card = screen.getByRole('region', { name: 'Hills' })
      expect(within(card).getByRole('img', { name: 'From your coach' })).toBeInTheDocument()
      expect(card).toHaveTextContent('Hills')
      expect(card).toHaveTextContent('6.5 km')
      expect(card).toHaveTextContent('45:00')
      expect(card).toHaveTextContent('10 x 1 min')
      fireEvent.click(within(card).getByRole('button', { name: 'Done' }))
      expect(savedRuns()).toEqual([
        expect.objectContaining({
          date: '2026-11-20',
          distanceKm: 6.5,
          durationSec: 2700,
          type: 'fast',
          focus: 'hills',
          effort: 6,
        }),
      ])
    })

    it('after saving, the plan details leave the address so Done cannot log it twice', () => {
      openLog([], '#/log?date=2026-11-20&km=6.5&min=45&type=easy&title=Easy+run')
      fireEvent.click(screen.getByRole('button', { name: 'Done' }))
      expect(window.location.hash).toBe('#/log')
    })

    it('Adjust opens the filled-in form to change what went differently', () => {
      openLog([], '#/log?date=2026-11-20&km=8&min=48&type=easy&title=Easy+run')
      fireEvent.click(screen.getByRole('button', { name: 'Adjust' }))
      expect(screen.queryByRole('region', { name: 'Easy run' })).toBeNull()
      expect(screen.getByLabelText('Distance (km)')).toHaveValue('8')
      expect(screen.getByLabelText('Distance (km)')).toHaveFocus()
      type('Distance (km)', '8.4')
      fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
      expect(savedRuns()[0]).toMatchObject({ distanceKm: 8.4, durationSec: 2880, effort: 2 })
    })
  })
})
