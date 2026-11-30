import { FieldError, TextField } from '../../../ui/form'
import type { StepProps } from '../stepProps'

/** The last step. `loginExists`: the login was already made, only the account is missing. */
export function LoginStep({
  draft,
  update,
  errors,
  loginExists,
}: StepProps & { loginExists: boolean }) {
  return (
    <div className="flex flex-col gap-6">
      {loginExists ? (
        <p className="text-muted">
          Your login already exists. Only your account is left to create.
        </p>
      ) : (
        <>
          <TextField
            id="email"
            label="Email"
            type="email"
            autoComplete="username"
            value={draft.email}
            onChange={(e) => update({ email: e.target.value })}
            error={errors.email}
          />
          <TextField
            id="password"
            label="Password"
            hint="At least 10 characters, with letters and numbers."
            type="password"
            autoComplete="new-password"
            value={draft.password}
            onChange={(e) => update({ password: e.target.value })}
            error={errors.password}
          />
        </>
      )}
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
        We store your answers and your runs in your account. Your password is stored scrambled, so
        nobody can read it.
      </p>
    </div>
  )
}
