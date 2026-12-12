// Finding one runner in a big squad: by typing, or by the first letter of the nickname.

/** Lower case without accents, so "sarka" finds "Šárka". */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** "Z" for "Zuzana", "S" for "Šárka", "#" for a name that doesn't start with a letter. */
export function initialOf(name: string): string {
  const first = [...plain(name)][0] ?? ''
  return /\p{L}/u.test(first) ? first.toUpperCase() : '#'
}

/** The letters in use, A to Z, with "#" last. */
export const initialsOf = (names: readonly string[]): string[] =>
  [...new Set(names.map(initialOf))].sort((a, b) =>
    a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b),
  )

/** Does any word of any of these names start with what was typed? Nothing typed finds everyone. */
export function startsWith(query: string, ...names: string[]): boolean {
  const q = plain(query.trim())
  return !q || names.some((n) => plain(` ${n}`).includes(` ${q}`))
}
