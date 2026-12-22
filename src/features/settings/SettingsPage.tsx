import { useContext, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { heartRateShown } from '../../config/privacy'
import { heartRateLeftOut, withoutHeartRate } from '../../domain/heartRate'
import { AuthContext } from '../../auth/authContext'
import { useData } from '../../data/dataContext'
import { afterSave } from '../../data/dataSource'
import { YourCoach } from '../invite/YourCoach'
import { GettingStarted } from '../onboarding/GettingStarted'
import { GarminCard } from './GarminCard'
import { GARMIN_ON } from '../../config/garmin'
import { createGarminDesk } from '../../data/garminDesk'
import { supabase } from '../../auth/supabase'
import { AccountCard } from '../auth/AccountCard'
import { DeleteAccount } from '../auth/DeleteAccount'
import { useProfile } from '../../profile/profileContext'
import { useRuns } from '../../runs/runsContext'
import {
  backupFileName,
  exportFileName,
  buildBackup,
  parseBackup,
  type ImportResult,
} from '../../storage/backup'
import { EMPTY_WALLET } from '../../domain/wallet'
import { useWallet } from '../../wallet/walletContext'
import { Button } from '../../ui/Button'
import { downloadTextFile } from '../../ui/download'
import { Notice } from '../../ui/Notice'

type ReadyImport = Extract<ImportResult, { ok: true }>

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function formatExportDate(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? 'an unknown date'
    : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(
        date,
      )
}

export function SettingsPage() {
  const { source, reload } = useData()
  const inAccount = source.kind === 'account'
  // The privacy notice and terms exist only where there are accounts.
  const authStatus = useContext(AuthContext)?.status
  const accountsExist = authStatus !== undefined && authStatus !== 'unavailable'
  const [busy, setBusy] = useState(false)
  const { profile, saveProfile, deleteProfile } = useProfile()
  const { runs, replaceAll } = useRuns()
  const { wallet, saveWallet, forgetKept } = useWallet()
  const navigate = useNavigate()
  const location = useLocation()
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const garmin = useMemo(
    () => (GARMIN_ON && inAccount && supabase ? createGarminDesk(supabase) : null),
    [inAccount],
  )
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<ReadyImport | null>(null)
  const [message, setMessage] = useState<{ tone: 'info' | 'warning'; text: string } | null>(() => {
    // Account data reloads after an import, so the confirmation travels with the page.
    const state = location.state as { imported?: unknown; leftOut?: unknown } | null
    const imported = state?.imported
    const leftOut = typeof state?.leftOut === 'string' ? ` ${state.leftOut}` : ''
    return typeof imported === 'number'
      ? { tone: 'info', text: `Imported ${plural(imported, 'run')}.${leftOut}` }
      : null
  })

  function handleExport() {
    const backup = buildBackup({ profile, runs, wallet })
    downloadTextFile(backupFileName(), JSON.stringify(backup, null, 2))
    setMessage({ tone: 'info', text: `Backup downloaded with ${plural(runs.length, 'run')}.` })
  }

  async function handleExportAll() {
    if (busy || !source.bank) return
    setBusy(true)
    const all = await source.bank.exportAll().catch(() => null)
    if (!mounted.current) return
    setBusy(false)
    if (!all) {
      setMessage({ tone: 'warning', text: 'We couldn’t get your data. Please try again.' })
      return
    }
    downloadTextFile(exportFileName(), JSON.stringify(all, null, 2))
    setMessage({ tone: 'info', text: 'Everything we hold about you was downloaded.' })
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // lets you pick the same file again
    if (!file) return
    const result = parseBackup(await file.text())
    setPending(result.ok ? result : null)
    setMessage(result.ok ? null : { tone: 'warning', text: result.error })
  }

  function applyImport() {
    if (!pending || busy) return
    const { profile: importedProfile, runs: importedRuns, wallet: importedWallet } = pending.data
    if (inAccount && importedProfile && importedProfile.age < 18) {
      setMessage({
        tone: 'warning',
        text: 'This backup’s profile is under 18, so it can’t go into an account. Nothing was changed.',
      })
      return
    }
    const kept =
      inAccount && !heartRateShown(true)
        ? withoutHeartRate(importedRuns)
        : { runs: importedRuns, stripped: 0 }
    setBusy(true)
    afterSave(replaceAll(importedProfile, kept.runs), (saved) => {
      setBusy(false)
      if (!saved && inAccount) {
        setMessage({
          tone: 'warning',
          text: 'We couldn’t import this backup. Nothing in your account was changed.',
        })
        return
      }
      if (!inAccount) saveWallet(importedWallet)
      setPending(null)
      if (inAccount) {
        if (!mounted.current) return // someone left or logged out meanwhile
        void navigate('/settings', {
          replace: true,
          state: { imported: importedRuns.length, leftOut: heartRateLeftOut(kept.stripped) },
        })
        reload() // the account gave the runs new ids: load them fresh
        return
      }
      if (importedProfile) saveProfile(importedProfile)
      else deleteProfile()
      setMessage({ tone: 'info', text: `Imported ${plural(importedRuns.length, 'run')}.` })
    })
  }

  function deleteAll() {
    if (busy) return
    if (inAccount) {
      if (!window.confirm('Delete ALL runs in your account? This can’t be undone.')) return
      setBusy(true)
      afterSave(replaceAll(null, []), (saved) => {
        setBusy(false)
        setMessage(
          saved
            ? { tone: 'info', text: 'All your runs are deleted.' }
            : { tone: 'warning', text: 'We couldn’t delete them. Nothing was changed.' },
        )
      })
      return
    }
    const ok = window.confirm(
      'Delete your profile, all runs and shop purchases from this browser? This can’t be undone. Export a backup first if you might want them back.',
    )
    if (!ok) return
    replaceAll(null, [])
    saveWallet(EMPTY_WALLET)
    forgetKept()
    deleteProfile()
    navigate('/onboarding', { replace: true })
  }

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Settings</h1>

      {/* Two columns on wide screens, so the page isn't one long scroll. */}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <AccountCard />
        <GettingStarted />
        {garmin ? <GarminCard desk={garmin} /> : null}

        <section
          aria-labelledby="data-heading"
          className="flex flex-col gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6"
        >
          <h2 id="data-heading" className="text-xl font-bold tracking-tight">
            Your data
          </h2>
          <p className="text-muted">
            {inAccount
              ? 'Your profile, runs, plan, XP and coins are saved in your account. “Download all my data” gives you everything we hold, including chats. “Export backup” is the file for moving to another device.'
              : 'Everything stays in this browser. Nothing is sent anywhere. Export a backup to keep it safe or to move to another device.'}
          </p>
          <p>
            <Link
              to="/profile"
              className="font-semibold text-accent underline-offset-4 hover:underline"
            >
              Edit your profile and runner
            </Link>
          </p>
          {accountsExist ? (
            <p>
              <Link
                to="/privacy"
                className="font-semibold text-accent underline-offset-4 hover:underline"
              >
                Privacy notice
              </Link>
              {' · '}
              <Link
                to="/terms"
                className="font-semibold text-accent underline-offset-4 hover:underline"
              >
                Terms
              </Link>
            </p>
          ) : null}
          <p>
            Runs in Garmin Connect?{' '}
            <Link
              to="/import"
              className="font-semibold text-accent underline-offset-4 hover:underline"
            >
              Import them from a CSV export
            </Link>
            .
          </p>

          <div className="flex flex-wrap gap-3">
            <Button onClick={handleExport}>Export backup</Button>
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              Import backup
            </Button>
            {inAccount ? (
              <Button variant="secondary" onClick={() => void handleExportAll()} disabled={busy}>
                Download all my data
              </Button>
            ) : null}
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              aria-label="Choose a ShortPace backup file"
              className="sr-only"
              tabIndex={-1}
              onChange={handleFile}
            />
          </div>

          {pending ? (
            <Notice tone="warning">
              <div className="flex flex-col gap-3">
                <p>
                  <strong>Replace your data?</strong> This backup from{' '}
                  {formatExportDate(pending.exportedAt)} has{' '}
                  {pending.data.profile ? 'a profile' : 'no profile'} and{' '}
                  {plural(pending.data.runs.length, 'run')}.{' '}
                  {inAccount
                    ? 'Importing replaces all runs in your account, and your profile if the backup has one. Distance, start date, XP, coins and purchases stay as they are'
                    : 'Importing replaces everything in this browser'}{' '}
                  ({plural(runs.length, 'run')} now).
                  {pending.skippedRuns
                    ? ` ${plural(pending.skippedRuns, 'damaged run')} will be skipped.`
                    : ''}
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button onClick={applyImport} disabled={busy}>
                    {busy ? 'Importing…' : 'Replace my data'}
                  </Button>
                  <Button variant="secondary" onClick={() => setPending(null)}>
                    Cancel
                  </Button>
                </div>
              </div>
            </Notice>
          ) : null}

          <div role="status">
            {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
          </div>
        </section>

        {source.invites ? (
          <section
            aria-labelledby="coach-heading"
            className="flex flex-col gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6"
          >
            <h2 id="coach-heading" className="text-xl font-bold tracking-tight">
              Your coach
            </h2>
            <YourCoach desk={source.invites} />
          </section>
        ) : null}

        <section
          aria-labelledby="danger-heading"
          className="flex flex-col gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6"
        >
          <h2 id="danger-heading" className="text-xl font-bold tracking-tight">
            Start over
          </h2>
          <p className="text-muted">
            {inAccount
              ? 'Deletes all runs in your account. Your profile, login, XP and coins stay.'
              : 'Deletes your profile, all runs and shop purchases from this browser.'}
          </p>
          <div>
            <Button variant="secondary" className="border-danger text-danger" onClick={deleteAll}>
              {inAccount ? 'Delete all my runs' : 'Delete all data'}
            </Button>
          </div>
        </section>

        <DeleteAccount />
      </div>
    </div>
  )
}
