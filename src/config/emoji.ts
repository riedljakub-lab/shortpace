// Emoji in chat. Reactions are a short fixed list (the database allows only these); the picker
// in the message box has a few more, picked for running and coaching.

export const REACTIONS = ['👍', '❤️', '😂', '🔥', '💪', '👏'] as const
export type Reaction = (typeof REACTIONS)[number]

export const EMOJI = [
  '👍',
  '👏',
  '💪',
  '🔥',
  '❤️',
  '😂',
  '😊',
  '😅',
  '🙌',
  '🎉',
  '🏃',
  '🏃‍♀️',
  '⏱️',
  '🏅',
  '🥇',
  '⛰️',
  '☀️',
  '🌧️',
  '❄️',
  '💧',
  '😴',
  '🤕',
  '🤔',
  '✅',
] as const
