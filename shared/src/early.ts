import { guide, type GuideKey } from './guide.js'

/**
 * Plants whose guide says to let the soil dry most or all of the way. Watering these early
 * is what rots them, so a round never suggests it. Say which for every new guide.
 */
const driesOut: Partial<Record<GuideKey, 'ALWAYS' | 'WINTER'>> = {
  'snake-plant': 'ALWAYS',
  'zz-plant': 'ALWAYS',
  hoya: 'ALWAYS',
  peperomia: 'ALWAYS',
  succulent: 'ALWAYS',
  'string-of-pearls': 'ALWAYS',
  'string-of-hearts': 'ALWAYS',
  'ponytail-palm': 'ALWAYS',
  'burros-tail': 'ALWAYS',
  'money-tree': 'ALWAYS',
  'african-milk-tree': 'ALWAYS',
  'woolly-senecio': 'ALWAYS',
  'desert-cactus': 'ALWAYS',
  'golden-pothos': 'WINTER',
  'elephant-ear': 'WINTER',
}

/** Whether a plant copes with water a little before its day. Never for one that isn't known. */
export function fineEarly(key: string | null, winterNow: boolean): boolean {
  if (key === null || !(key in guide) || 'garden' in guide[key as GuideKey]) return false
  const dries = driesOut[key as GuideKey]
  return !(dries === 'ALWAYS' || (dries === 'WINTER' && winterNow))
}

/** How many days early is still close enough: a fifth of the wait, from 1 day to 3. */
export const earlyDays = (wait: number) => Math.min(3, Math.max(1, Math.floor(wait / 5)))
