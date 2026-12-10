import { FieldError, TextField } from '../../../ui/form'
import type { StepProps } from '../stepProps'

/** The last step with accounts: what must be true before an account is made. */
export function ConfirmStep({ draft, update, errors }: StepProps) {
  return (
    <div className="flex flex-col gap-6">
      <TextField
        id="realName"
        label="Real name (optional)"
        hint="Only you and your coach see it."
        autoComplete="name"
        maxLength={100}
        value={draft.realName}
        onChange={(e) => update({ realName: e.target.value })}
        error={errors.realName}
      />
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={draft.isCoach}
          onChange={(e) => update({ isCoach: e.target.checked })}
          className="mt-0.5 size-5 shrink-0 accent-accent"
        />
        <span>
          <span className="font-medium">I am also a coach</span>
          <span className="block text-sm text-muted">
            Opens the coach screens. You only see a runner’s data after they accept you.
          </span>
        </span>
      </label>
      {/* One tick says both: the age rule and the notice. */}
      <div data-invalid={errors.consent ? true : undefined} className="flex flex-col gap-1">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
          <input
            type="checkbox"
            checked={draft.consent}
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby={errors.consent ? 'consent-error' : undefined}
            onChange={(e) => update({ adult: e.target.checked, consent: e.target.checked })}
            className="mt-0.5 size-5 shrink-0 accent-accent"
          />
          <span className="font-medium">
            I’m 18 or older and I agree to the{' '}
            <a
              href="#/privacy"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-accent underline"
            >
              privacy notice
            </a>
            .
          </span>
        </label>
        {errors.consent ? <FieldError id="consent-error">{errors.consent}</FieldError> : null}
      </div>
      <p className="text-sm text-muted">
        We store your answers and your runs in your account, so your runner is yours on any device.
      </p>
    </div>
  )
}
