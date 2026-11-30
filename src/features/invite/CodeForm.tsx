import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/form'
import { cleanCode } from './code'

/** Typing a code. Also shown in Settings. */
export function CodeForm() {
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()
  const navigate = useNavigate()
  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const code = cleanCode(text)
    if (code.length === 8) void navigate(`/invite/${code}`)
    else setError('A code has 8 letters and numbers, like K7QM-4XPD.')
  }
  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col items-start gap-3">
      <TextField
        id="invite-code"
        label="Code from your coach"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setError(undefined)
        }}
        error={error}
      />
      <Button type="submit">Show invitation</Button>
    </form>
  )
}
