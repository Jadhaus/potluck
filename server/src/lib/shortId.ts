import { randomInt } from 'node:crypto'

// No vowels, so no accidental words, and no 0, 1 or l to misread on a tag.
const alphabet = '23456789bcdfghjkmnpqrstvwxyz'

/**
 * A permanent id short enough for a printed tag. 28^10 is about 300 trillion,
 * so a clash is next to impossible, and the primary key would refuse it.
 */
export function shortId(): string {
  return Array.from({ length: 10 }, () => alphabet[randomInt(alphabet.length)]).join('')
}
