/** Voice messages. The database enforces the same numbers (a test compares them). */
export const VOICE = {
  maxSeconds: 120,
  keepDays: 90,
  maxBytes: 2_097_152,
  /** Speech needs little: 2 minutes stay around half a megabyte. A browser may ignore this. */
  bitsPerSecond: 32_000,
} as const

/** First one the browser can record wins. AAC plays everywhere, so it goes first. */
export const VOICE_TYPES = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/webm;codecs=opus',
  'audio/mp4',
  'audio/ogg;codecs=opus',
] as const
