import { TextField } from '../../../ui/form'
import type { StepProps } from '../stepProps'

/** The first step with accounts: only people with a confirmed email get to the questions. */
export function LoginStep({ draft, update, errors }: StepProps) {
  return (
    <div className="flex flex-col gap-6">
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
      <p className="text-sm text-muted">
        We’ll email you a link to confirm it’s you. Your password is stored scrambled, so nobody can
        read it.
      </p>
    </div>
  )
}
