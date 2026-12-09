import { FieldError } from '../../../ui/form'
import type { StepProps } from '../stepProps'

/** The last step with accounts: what must be true before an account is made. */
export function ConfirmStep({ draft, update, errors }: StepProps) {
  return (
    <div className="flex flex-col gap-6">
      <div data-invalid={errors.adult ? true : undefined} className="flex flex-col gap-1">
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={draft.adult}
            aria-invalid={errors.adult ? true : undefined}
            aria-describedby={errors.adult ? 'adult-error' : undefined}
            onChange={(e) => update({ adult: e.target.checked })}
            className="size-5 accent-accent"
          />
          <span className="font-medium">I’m 18 or older</span>
        </label>
        {errors.adult ? <FieldError id="adult-error">{errors.adult}</FieldError> : null}
      </div>
      <div data-invalid={errors.consent ? true : undefined} className="flex flex-col gap-1">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
          <input
            type="checkbox"
            checked={draft.consent}
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby={errors.consent ? 'consent-error' : undefined}
            onChange={(e) => update({ consent: e.target.checked })}
            className="mt-0.5 size-5 shrink-0 accent-accent"
          />
          <span className="font-medium">
            I agree to the{' '}
            <a
              href="#/privacy"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-accent underline"
            >
              privacy notice
            </a>
            . My age and heart rate are health data, and ShortPace uses them to run my plan.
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
