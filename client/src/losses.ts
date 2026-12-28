import type { LossCause, Plant } from '@potluck/shared'

export const causeWords = {
  TOO_MUCH_WATER: 'Too much water',
  TOO_LITTLE_WATER: 'Too little water',
  TOO_LITTLE_LIGHT: 'Too little light',
  TOO_MUCH_SUN: 'Too much sun',
  TOO_COLD: 'Too cold',
  DRY_AIR: 'Air too dry',
  PESTS: 'Pests',
  DISEASE: 'Disease',
  MOVE: 'Repotting or a move',
  OLD_AGE: 'Old age',
} satisfies Record<LossCause, string>

/** What several had in common, and what in Potluck could help. Nothing for old age, which is no pattern. */
const patterns: Partial<Record<LossCause, { had: string; tip?: string }>> = {
  TOO_MUCH_WATER: {
    had: 'got too much water',
    tip: "Feel the soil before you water. If it's still damp, say so under Check the soil, and that pot waits longer.",
  },
  TOO_LITTLE_WATER: {
    had: 'got too little water',
    tip: 'The daily reminder in Settings says when something is ready for water.',
  },
  TOO_LITTLE_LIGHT: { had: 'got too little light', tip: "A plant's care guide says how much light it likes." },
  TOO_MUCH_SUN: { had: 'got too much sun', tip: "A plant's care guide says how much light it likes." },
  TOO_COLD: { had: 'got too cold', tip: "A plant's care guide says the lowest temperature it can take." },
  DRY_AIR: { had: 'had air that was too dry', tip: "A plant's care guide says if it likes humid air." },
  PESTS: { had: 'had pests' },
  DISEASE: { had: 'had a disease' },
  MOVE: { had: 'struggled after repotting or a move' },
}

/** Fewer could be chance. */
const several = 3
/** Old losses stop counting, so a pattern can end. */
const years = 2

/**
 * Causes that several plants shared lately, most common first. Cuttings that never got their own pot
 * are left out: many fail whatever anyone does, and "What has worked" counts them.
 */
export function lossPatterns(past: Plant[], today: string): { cause: LossCause; words: string; tip?: string }[] {
  const since = `${Number(today.slice(0, 4)) - years}${today.slice(4)}`
  const died = past.flatMap(({ ended, propagation }) =>
    ended?.how === 'DIED' && ended.on >= since && !(propagation && !propagation.pottedOn) ? [ended.cause] : [],
  )
  return (Object.keys(patterns) as LossCause[])
    .map((cause) => ({ cause, count: died.filter((one) => one === cause).length }))
    .filter(({ count }) => count >= several)
    .sort((a, b) => b.count - a.count)
    .map(({ cause, count }) => ({
      cause,
      words: `${count} of the ${died.length} plants that died in the last ${years} years likely ${patterns[cause]?.had}.`,
      tip: patterns[cause]?.tip,
    }))
}
