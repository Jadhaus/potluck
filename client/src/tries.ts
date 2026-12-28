import type { Plant, PropagationMedium } from '@potluck/shared'
import { propagationMedia } from '@potluck/shared'
import type { Everything } from './api'

type Tried = Plant & { propagation: NonNullable<Plant['propagation']> }

/**
 * Potted up counts as worked, and so does leaving for another reason once it had roots. One that
 * went before it had roots, without dying, says nothing about how well it would have done.
 */
export function outcome({ propagation, ended }: Tried): 'WORKED' | 'FAILED' | 'GROWING' | 'UNKNOWN' {
  if (propagation.pottedOn) return 'WORKED'
  if (!ended) return 'GROWING'
  if (ended.how === 'DIED') return 'FAILED'
  return propagation.rootedOn ? 'WORKED' : 'UNKNOWN'
}

export interface Tries {
  worked: number
  /** Worked or failed. */
  finished: number
  growing: number
  unknown: number
  /** The middle one of the days from start to roots, or null when nobody noted any. */
  daysToRoot: number | null
  /** How many that's from. */
  timed: number
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

function count(plants: Tried[]): Tries {
  const all = plants.map(outcome)
  const of = (what: ReturnType<typeof outcome>) => all.filter((one) => one === what).length
  const days = plants
    .flatMap(({ propagation: { startedOn, rootedOn } }) => (rootedOn ? [daysBetween(startedOn, rootedOn)] : []))
    .sort((a, b) => a - b)
  const middle = days.length / 2
  return {
    worked: of('WORKED'),
    finished: of('WORKED') + of('FAILED'),
    growing: of('GROWING'),
    unknown: of('UNKNOWN'),
    // The middle, not the average, so one very slow cutting doesn't move it much.
    daysToRoot: days.length ? Math.round((days[Math.floor(middle)]! + days[Math.ceil(middle) - 1]!) / 2) : null,
    timed: days.length,
  }
}

/** By the month it was started. Months, because spring isn't the same time everywhere. */
export const seasons = ['Dec to Feb', 'Mar to May', 'Jun to Aug', 'Sep to Nov'] as const
export const seasonOf = (day: string) => seasons[Math.floor((Number(day.slice(5, 7)) % 12) / 3)]!

/** Every cutting there has been, counted together and in each group. The most tried comes first. */
export function countTries({ plants, past }: Everything) {
  const tried = [...plants, ...past].filter((plant): plant is Tried => plant.propagation !== null)
  function group<K extends string | null>(keys: readonly K[], keysOf: (plant: Tried) => readonly K[]) {
    return keys
      .map((key) => ({ key, ...count(tried.filter((plant) => keysOf(plant).includes(key))) }))
      .filter(({ finished, growing, unknown }) => finished + growing + unknown > 0)
      .sort((a, b) => b.finished - a.finished)
  }
  const parents = (plant: Tried): (string | null)[] =>
    plant.parents.length > 0 ? plant.parents.map(({ id }) => id) : [null]
  return {
    all: count(tried),
    media: group<PropagationMedium>(propagationMedia, ({ propagation }) => [propagation.medium]),
    seasons: seasons
      .map((key) => ({ key, ...count(tried.filter(({ propagation }) => seasonOf(propagation.startedOn) === key)) }))
      .filter(({ finished, growing, unknown }) => finished + growing + unknown > 0),
    /** Null is for cuttings with no parent here. A cross counts for both of its parents. */
    parents: group([...new Set(tried.flatMap(parents))], parents),
  }
}

/** From this many, a percentage says something. Before, it only looks precise. */
const enoughForPercent = 10

/** "3 of 4 worked", and from 10 tries "9 of 12 worked (75%)". */
export function workedWords({ worked, finished }: Tries): string {
  if (finished === 0) return 'None finished yet'
  const percent = finished >= enoughForPercent ? ` (${Math.round((worked / finished) * 100)}%)` : ''
  return `${worked} of ${finished} worked${percent}`
}

/** "Roots in about 18 days (3 timed)". */
export function rootWords({ daysToRoot, timed }: Tries): string | undefined {
  if (daysToRoot === null) return undefined
  if (daysToRoot === 0) return `Roots within a day (${timed} timed)`
  const days = daysToRoot === 1 ? '1 day' : `${daysToRoot} days`
  return timed === 1 ? `Roots in ${days} (1 timed)` : `Roots in about ${days} (${timed} timed)`
}
