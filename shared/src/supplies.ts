import { sameIngredient, type Part } from './soil.js'
import { illinois, type GuideFact } from './sources.js'

export const supplyKinds = ['SOIL', 'FERTILIZER', 'OTHER'] as const
export type SupplyKind = (typeof supplyKinds)[number]
/** How much is left. Rough on purpose, because nobody weighs a bag of perlite. */
export const supplyLevels = ['ENOUGH', 'LOW', 'OUT'] as const
export type SupplyLevel = (typeof supplyLevels)[number]

type Stock = { name: string; level: SupplyLevel }

/** How much there is of an ingredient, or null when it isn't in the supplies. */
export const stockOf = (ingredient: string, supplies: Stock[]): SupplyLevel | null =>
  supplies.find(({ name }) => sameIngredient(name, ingredient))?.level ?? null

/** What a recipe needs that isn't at home. Running low still counts as having it. */
export const missingFrom = (parts: Part[], supplies: Stock[]): Part[] =>
  parts.filter(({ name }) => [null, 'OUT'].includes(stockOf(name, supplies)))

/** How much wider the next pot should be. */
export const nextPotSize: GuideFact & { least: number; best: number; most: number } = {
  least: 20,
  best: 51,
  most: 65,
  basis: 'WORKED_OUT',
  sources: [illinois('blogs/good-growing/2018-03-19-tips-repotting-houseplants')],
  note: 'The page says 2 inches wider, with drainage holes. Anything from about 1 to 2½ inches counts here.',
}

interface PotSize {
  type: string
  diameterMm: number | null
  hasDrainage: boolean | null
}

/** The empty pot closest to the right size for a plant that outgrew this one. */
export function nextPot<T extends PotSize>(now: PotSize, empty: T[]): T | undefined {
  const { diameterMm } = now
  if (!diameterMm) return undefined
  const { least, best, most } = nextPotSize
  const off = (pot: T) => Math.abs((pot.diameterMm ?? 0) - diameterMm - best)
  return empty
    .filter((pot) => {
      const wider = (pot.diameterMm ?? 0) - diameterMm
      const suits = ['POT', 'PLANTER', 'HANGING_BASKET'].includes(pot.type) && pot.hasDrainage !== false
      return suits && wider >= least && wider <= most
    })
    .sort((a, b) => off(a) - off(b))[0]
}
