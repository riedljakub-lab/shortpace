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
      <p className="text-sm text-muted">
        We store your answers and your runs in your account, so your runner is yours on any device.
      </p>
    </div>
  )
}
