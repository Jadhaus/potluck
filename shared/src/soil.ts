/**
 * What to mix for a pot: which mix suits its plants, what goes in it, and how much. See
 * docs/care-guide.md before changing it. How fast each mix dries is in fit.ts.
 */
import { iowaMix, type SoilMix } from './fit.js'
import { houseplant, type GuideKey } from './guide.js'
import {
  adansoniiRhs,
  alocasiaRhs,
  anthuriumRhs,
  calatheaRhs,
  ctenantheRhs,
  estimate,
  fernWisconsin,
  figsRhs,
  hoyaIowa,
  monsteraPenn,
  nematanthusRhs,
  nybg,
  orchidRhs,
  peperomiaRhs,
  philodendronRhs,
  satinUconn,
  stated,
  succulentIowa,
  uconnOrchid,
  workedOut,
  type GuideFact,
} from './sources.js'

/** Every link was last read on this day or later. */
export const soilChecked = '2026-12-28'

type Suits = GuideFact & { mix: SoilMix }
const asSucculent: Suits = {
  mix: 'GRITTY',
  ...workedOut('From general advice for succulents.', succulentIowa),
}

/** The mix each houseplant does well in. Garden plants have none. */
const suits: Partial<Record<GuideKey, Suits>> = {
  'golden-pothos': { mix: 'STANDARD', ...stated(nybg('pothos')) },
  monstera: {
    mix: 'CHUNKY',
    ...workedOut('From a mix that drains well, with bark or perlite added if you like.', monsteraPenn),
  },
  'spider-plant': { mix: 'STANDARD', ...stated(nybg('spiderplant')) },
  'snake-plant': {
    mix: 'GRITTY',
    ...workedOut('From quick-draining soil with a third sand or perlite.', nybg('snakeplant')),
  },
  'zz-plant': {
    mix: 'CHUNKY',
    ...estimate(
      'The source names no mix. It says the plant comes from sandy soil, and that it rots when water stays in the pot.',
      nybg('zzplant'),
    ),
  },
  'boston-fern': { mix: 'MOISTURE', ...stated(fernWisconsin) },
  'moth-orchid': { mix: 'BARK', ...stated(orchidRhs, uconnOrchid) },
  'fiddle-leaf-fig': {
    mix: 'CHUNKY',
    ...workedOut('From potting mix with some perlite added.', nybg('fiddleleaffig')),
  },
  'rubber-plant': {
    mix: 'CHUNKY',
    ...workedOut('From potting mix with fine bark added, for indoor figs in general.', figsRhs),
  },
  'prayer-plant': {
    mix: 'MOISTURE',
    ...workedOut('From potting mix with some peat and sand added. Peat holds water.', nybg('prayerplant')),
  },
  calathea: { mix: 'MOISTURE', ...stated(calatheaRhs) },
  hoya: { mix: 'CHUNKY', ...stated(hoyaIowa) },
  peperomia: { mix: 'CHUNKY', ...stated(peperomiaRhs) },
  succulent: { mix: 'GRITTY', ...stated(succulentIowa) },
  'string-of-pearls': asSucculent,
  'string-of-hearts': asSucculent,
  'ponytail-palm': asSucculent,
  'burros-tail': asSucculent,
  'african-milk-tree': asSucculent,
  'desert-cactus': asSucculent,
  'woolly-senecio': asSucculent,
  philodendron: { mix: 'CHUNKY', ...stated(philodendronRhs) },
  'satin-pothos': { mix: 'CHUNKY', ...stated(satinUconn) },
  'monstera-adansonii': {
    mix: 'CHUNKY',
    ...workedOut(
      'From advice for Monstera deliciosa. The page for this one says ordinary potting mix is fine.',
      monsteraPenn,
      adansoniiRhs,
    ),
  },
  'mini-monstera': {
    mix: 'CHUNKY',
    ...estimate('No source covers this plant. This is the same as for philodendron.', philodendronRhs),
  },
  'money-tree': {
    mix: 'CHUNKY',
    ...workedOut('From equal amounts of compost and sand or perlite, with some peat.', nybg('pachira')),
  },
  anthurium: { mix: 'CHUNKY', ...stated(anthuriumRhs) },
  'elephant-ear': {
    mix: 'CHUNKY',
    ...workedOut('From three parts potting mix to one part grit.', alocasiaRhs),
  },
  'fishbone-prayer-plant': { mix: 'STANDARD', ...stated(ctenantheRhs) },
  'clog-plant': { mix: 'STANDARD', ...stated(nematanthusRhs) },
  dendrobium: { mix: 'BARK', ...stated(nybg('Dendrobium')) },
}
export const suitedMix = (key: GuideKey): Suits | undefined => suits[key]

export interface Part {
  name: string
  parts: number
}

/** Potluck's own recipe for each mix. */
export const mixRecipes: Record<SoilMix, GuideFact & { parts: Part[] }> = {
  STANDARD: {
    parts: [{ name: 'Potting mix', parts: 1 }],
    ...estimate('Any ordinary bag for houseplants, as it comes.', iowaMix),
  },
  MOISTURE: {
    parts: [
      { name: 'Potting mix', parts: 2 },
      { name: 'Coir', parts: 1 },
      { name: 'Vermiculite', parts: 1 },
    ],
    ...estimate(
      "The sources say peat, or coir in its place, and vermiculite hold water. They don't say how much to use.",
      fernWisconsin,
      iowaMix,
    ),
  },
  CHUNKY: {
    parts: [
      { name: 'Potting mix', parts: 2 },
      { name: 'Orchid bark', parts: 1 },
      { name: 'Perlite', parts: 1 },
    ],
    ...workedOut('The pages give these amounts, with an acidic potting mix.', anthuriumRhs, peperomiaRhs),
  },
  GRITTY: {
    parts: [
      { name: 'Potting mix', parts: 1 },
      { name: 'Perlite', parts: 1 },
      { name: 'Coarse grit', parts: 1 },
    ],
    ...workedOut(
      'From one part potting mix to two parts perlite, grit or pumice. A bag of cactus mix works too.',
      succulentIowa,
    ),
  },
  BARK: {
    parts: [
      { name: 'Orchid bark', parts: 4 },
      { name: 'Perlite', parts: 1 },
      { name: 'Charcoal', parts: 1 },
    ],
    ...estimate("The source says what goes in, but not how much. A bag of orchid mix works too.", uconnOrchid),
  },
  MOSS: {
    parts: [{ name: 'Sphagnum moss', parts: 1 }],
    ...estimate('Soak it, squeeze it out and pack it loosely.', nybg('Dendrobium')),
  },
}

/** What to offer first when someone types an ingredient, so the same thing gets the same name. */
export const ingredients = [
  ...new Set([
    ...Object.values(mixRecipes).flatMap(({ parts }) => parts.map(({ name }) => name)),
    'Cactus mix',
    'Compost',
    'LECA',
    'Peat moss',
    'Pumice',
    'Sand',
    'Worm castings',
  ]),
].sort((a, b) => a.localeCompare(b, 'en'))

/** Whether two names mean the same ingredient. */
export const sameIngredient = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export const soilReasons = [
  'STAYS_DAMP',
  'NO_DRAINAGE',
  'WATERED_OFTEN',
  'DRIES_FAST',
  'SMALL_POROUS',
  'WATERED_RARELY',
] as const
/** Why it's another mix than the plant's usual one. The first three ask for one that dries faster. */
export type SoilReason = (typeof soilReasons)[number]
const wantsFaster: SoilReason[] = ['STAYS_DAMP', 'NO_DRAINAGE', 'WATERED_OFTEN']

const dayMs = 24 * 60 * 60 * 1000
const fewestWaits = 4

/**
 * Whether a plant is watered much more or less often than its dates say. Only with a few waits to
 * go by, and compared with the shorter and the longer of its two numbers, so winter isn't a habit.
 */
export function wateringHabit(
  /** Any order, and a day can be there twice. */
  days: string[],
  numbers: { days: number; winterDays: number | null } | null,
): 'WATERED_OFTEN' | 'WATERED_RARELY' | null {
  if (!numbers) return null
  const latest = [...new Set(days)].sort().slice(-7)
  const waits = latest.slice(1).map((day, i) => (Date.parse(day) - Date.parse(latest[i]!)) / dayMs)
  if (waits.length < fewestWaits) return null
  const usual = waits.sort((a, b) => a - b)[Math.floor(waits.length / 2)]!
  if (usual <= numbers.days * 0.6) return 'WATERED_OFTEN'
  return usual >= (numbers.winterDays ?? numbers.days) * 1.6 ? 'WATERED_RARELY' : null
}

export interface SoilNeeds {
  plants: { id: string; guide: GuideKey | null; habit: ReturnType<typeof wateringHabit> }[]
  pot: { diameterMm: number | null; material: string | null; hasDrainage: boolean | null }
  /** From the pot's soil checks. Above 0 when it stays damp for longer than expected. */
  learned: number
}

export interface SoilSuggestion {
  mix: SoilMix
  /** The plant it's for. */
  plantId: string
  /** What that plant usually grows in. */
  usual: SoilMix
  /** Empty when it's the usual one. */
  why: SoilReason[]
  /** Others in the pot that would like something damper. */
  others: string[]
}

/** From what holds water for longest to what dries fastest. Only the middle ones trade places. */
const byDryness: SoilMix[] = ['MOSS', 'MOISTURE', 'STANDARD', 'CHUNKY', 'GRITTY', 'BARK']
const flexible: SoilMix[] = ['MOISTURE', 'STANDARD', 'CHUNKY']

/**
 * The mix for a pot, or null when no plant in it has a guide that says. It starts from what the plant
 * likes, and moves one step at most for the pot and how it's watered. Succulents and orchids never
 * move, because wet roots kill them sooner than dry ones. In a shared pot, the plant that needs the
 * fastest drying one decides, for the same reason.
 */
export function suggestSoil({ plants, pot, learned }: SoilNeeds): SoilSuggestion | null {
  const known = plants
    .flatMap((plant) => {
      const usual = plant.guide && houseplant(plant.guide) && suitedMix(plant.guide)?.mix
      return usual ? [{ ...plant, usual }] : []
    })
    .sort((a, b) => byDryness.indexOf(b.usual) - byDryness.indexOf(a.usual))
  const [first] = known
  if (!first) return null

  const small = pot.diameterMm !== null && pot.diameterMm < 135
  const porous = pot.material === 'TERRACOTTA' || pot.material === 'FABRIC'
  const all = [
    learned > 0 && 'STAYS_DAMP',
    learned < 0 && 'DRIES_FAST',
    pot.hasDrainage === false && 'NO_DRAINAGE',
    small && porous && 'SMALL_POROUS',
    // Soil checks say what the soil does, so they beat a guess from how often it's watered.
    learned === 0 && first.habit,
  ].filter((reason): reason is SoilReason => Boolean(reason))
  const faster = all.filter((reason) => wantsFaster.includes(reason))
  const slower = all.filter((reason) => !wantsFaster.includes(reason))
  const step = Math.sign(faster.length - slower.length)
  const at = flexible.indexOf(first.usual)
  const mix = (at >= 0 && flexible[at + step]) || first.usual
  return {
    mix,
    plantId: first.id,
    usual: first.usual,
    why: mix === first.usual ? [] : step > 0 ? faster : slower,
    others: known.filter(({ usual }) => usual !== first.usual && usual !== mix).map(({ id }) => id),
  }
}

/** Only these are round enough for a width to say how much they hold. */
const round = ['POT', 'HANGING_BASKET', 'PLANTER', 'GLASS']
export const isRound = (type: string) => round.includes(type)

/**
 * About how many ml of mix fill a round pot, to a little below the rim. Potluck's estimate: most pots
 * are nearly as deep as they're wide, and narrower at the bottom.
 */
export function potMl({ diameterMm, heightMm }: { diameterMm: number; heightMm: number | null }): number {
  const deep = heightMm ?? diameterMm * 0.9
  const filled = deep - Math.min(25, deep * 0.15)
  const bottom = diameterMm * 0.7
  return ((Math.PI * filled) / 12) * (diameterMm ** 2 + diameterMm * bottom + bottom ** 2) * 0.001
}

/** How much of each ingredient makes that much. */
export function amountsFor(parts: Part[], ml: number): { name: string; ml: number }[] {
  const total = parts.reduce((sum, part) => sum + part.parts, 0)
  return parts.map((part) => ({ name: part.name, ml: (ml * part.parts) / total }))
}
