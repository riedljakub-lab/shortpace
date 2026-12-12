import { useRef, useState } from 'react'
import { EMOJI, REACTIONS, type Reaction } from '../../config/emoji'
import { useOutside } from '../../ui/useOutside'

const PICK =
  'grid size-10 place-items-center rounded-lg text-xl hover:bg-accent-soft aria-pressed:bg-accent-soft aria-pressed:ring-2 aria-pressed:ring-accent'

/** A button under the message box that opens a grid of emoji; a tap puts one where you type. */
export function EmojiButton({
  onPick,
  disabled,
}: {
  onPick: (emoji: string) => void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useOutside(box, open, () => setOpen(false))
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="chat-emoji"
        aria-label="Add emoji"
        title="Add emoji"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="grid min-h-11 min-w-11 place-items-center rounded-md border border-control bg-surface text-xl hover:bg-accent-soft disabled:opacity-50"
      >
        <span aria-hidden="true">🙂</span>
      </button>
      {open ? (
        <div
          id="chat-emoji"
          role="group"
          aria-label="Emoji"
          className="absolute bottom-full left-0 z-10 mb-2 grid w-max grid-cols-6 gap-1 rounded-xl border border-hairline bg-surface p-2 shadow-hero"
        >
          {EMOJI.map((e) => (
            <button key={e} type="button" className={PICK} onClick={() => onPick(e)}>
              {e}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/**
 * Under a message: the reaction it has, and (on messages sent to you, in an open chat) a button
 * to react or change it. Tapping your own reaction again takes it back.
 */
export function Reactions({
  reaction,
  mine,
  canReact,
  other,
  onReact,
}: {
  reaction?: Reaction
  mine: boolean
  canReact: boolean
  other: string
  onReact: (next: Reaction | null) => void
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useOutside(box, open, () => setOpen(false))
  const shownReaction = reaction ? (
    <span
      className="rounded-full border border-hairline bg-surface px-2 py-0.5 text-sm text-ink shadow-card"
      aria-label={mine ? `${other} reacted ${reaction}` : `You reacted ${reaction}`}
      role="img"
    >
      {reaction}
    </span>
  ) : null
  if (mine || !canReact)
    return shownReaction ? (
      <div className={mine ? 'flex justify-end' : 'flex'}>{shownReaction}</div>
    ) : null
  return (
    <div ref={box} className="flex flex-wrap items-center gap-1">
      {open ? (
        <div
          role="group"
          aria-label="React"
          className="flex gap-0.5 rounded-full border border-hairline bg-surface p-1 shadow-card"
        >
          {REACTIONS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={reaction === r}
              className="grid size-9 place-items-center rounded-full text-lg hover:bg-accent-soft aria-pressed:bg-accent-soft"
              onClick={() => {
                onReact(reaction === r ? null : r)
                setOpen(false)
              }}
            >
              {r}
            </button>
          ))}
        </div>
      ) : (
        <>
          {shownReaction}
          <button
            type="button"
            aria-label={reaction ? 'Change reaction' : 'React'}
            title="React"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className="grid size-8 place-items-center rounded-full text-muted hover:bg-accent-soft hover:text-ink"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="13" r="8" />
              <path d="M8 15c1.5 1.5 4.5 1.5 6 0M8.5 11h0M13.5 11h0M19 2v5M16.5 4.5h5" />
            </svg>
          </button>
        </>
      )}
    </div>
  )
}
