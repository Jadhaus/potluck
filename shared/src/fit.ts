/**
 * How a pot and its light change the care guide's watering days. See docs/care-guide.md before
 * changing it. Only the guide's own numbers are changed, never one a person set.
 */
import type { AirLevel } from './air.js'
import type { GuideFact, GuideSource } from './guide.js'

export const soilMixes = ['STANDARD', 'MOISTURE', 'CHUNKY', 'GRITTY', 'BARK', 'MOSS'] as const
export type SoilMix = (typeof soilMixes)[number]

export const windows = ['NORTH', 'EAST', 'SOUTH', 'WEST', 'NONE'] as const
/** Up to 3 feet from the window, 3 to 5, 5 to 10, or more. */
export const windowDistances = ['BESIDE', 'NEAR', 'AWAY', 'FAR'] as const
export type LightLevel = 'DIRECT' | 'BRIGHT' | 'MEDIUM' | 'LOW'

export interface Light {
  window: (typeof windows)[number] | null
  /** Set only for a window with a direction. */
  distance: (typeof windowDistances)[number] | null
  /** Hours a day. Null for none. */
  growLightHours: number | null
}

export interface PotFacts {
  diameterMm: number | null
  material: string | null
  soilMix: SoilMix | null
  light: Light | null
  /** How its room compares with most homes, from sensors. Left out when nothing measures it. */
  air?: { temperature: AirLevel | null; humidity: AirLevel | null }
}

const source = (name: string, url: string): GuideSource => ({ name, url })
const uconn = source(
  'University of Connecticut',
  'https://homegarden.cahnr.uconn.edu/factsheets/houseplant-watering-recommendations/',
)
const wisconsin = source(
  'University of Wisconsin',
  'https://hort.extension.wisc.edu/articles/houseplant-care/',
)
const illinoisClay = source(
  'University of Illinois (containers)',
  'https://extension.illinois.edu/news-releases/6-tips-watering-container-gardens',
)
const illinoisLight = source(
  'University of Illinois (light)',
  'https://extension.illinois.edu/houseplants/lighting',
)
const iowa = source(
  'Iowa State University',
  'https://yardandgarden.extension.iastate.edu/how-to/how-care-houseplants',
)
export const iowaMix = source(
  'Iowa State University (potting mixes)',
  'https://yardandgarden.extension.iastate.edu/article/2025/03/potting-media-components-and-handling',
)
const iowaSucculents = source(
  'Iowa State University (succulents)',
  'https://yardandgarden.extension.iastate.edu/how-to/growing-succulents-indoors',
)

/** Sources agree which way each one goes. None says how much, so every amount is an estimate. */
const estimate = (note: string, ...sources: GuideSource[]) => ({
  basis: 'ESTIMATE' as const,
  note,
  sources,
})
const size = estimate(
  "Small pots dry faster than large ones. The sources don't say how much faster.",
  wisconsin,
  iowaSucculents,
)
const porous = estimate(
  "It dries faster than plastic or glazed pots. The sources don't say how much faster.",
  illinoisClay,
)
const mix = estimate(
  "What a mix is made of changes how much water it holds. The sources don't say how many days that makes.",
  iowaMix,
  iowaSucculents,
)
const light = estimate(
  "Light changes how fast a plant uses water. The sources don't say how much. How bright a window is comes from the University of Illinois.",
  uconn,
  iowa,
  illinoisLight,
)
const air = estimate(
  "Plants dry out faster in warm or dry air. The sources don't say how much faster.",
  uconn,
)

/** `times` is how much longer the wait gets, so under 1 is sooner. */
export const fitRules = {
  SIZE_TINY: { times: 0.65, ...size },
  SIZE_SMALL: { times: 0.8, ...size },
  SIZE_LARGE: { times: 1.2, ...size },
  SIZE_HUGE: { times: 1.4, ...size },
  TERRACOTTA: { times: 0.8, ...porous },
  FABRIC: { times: 0.8, ...porous },
  // Compared with regular potting mix. See `mix` in the guide for plants that expect another.
  MIX_STANDARD: { times: 1, ...mix },
  MIX_MOISTURE: { times: 1.2, ...mix },
  MIX_CHUNKY: { times: 0.85, ...mix },
  MIX_GRITTY: { times: 0.75, ...mix },
  MIX_BARK: { times: 0.75, ...mix },
  MIX_MOSS: { times: 1.2, ...mix },
  LIGHT_DIRECT: { times: 0.8, ...light },
  LIGHT_MEDIUM: { times: 1.2, ...light },
  LIGHT_LOW: { times: 1.5, ...light },
  // Small on purpose: the guide's winter days already allow for some of it.
  AIR_COOL: { times: 1.1, ...air },
  AIR_WARM: { times: 0.9, ...air },
  AIR_DRY: { times: 0.9, ...air },
  AIR_HUMID: { times: 1.1, ...air },
} satisfies Record<string, GuideFact & { times: number }>

export type FitRule = keyof typeof fitRules
export const fitRuleKeys = Object.keys(fitRules) as [FitRule, ...FitRule[]]

/** Together they never take the wait below half or above 1.75 times the guide's. */
export const fitLimits = { least: 0.5, most: 1.75 }

/** How the soil felt: still too damp to water, ready, or drier than it should get. */
export const soilFeels = ['DAMP', 'RIGHT', 'DRY'] as const
export type SoilFeel = (typeof soilFeels)[number]

/**
 * What soil checks change, on top of the rest. Each one that counts moves the wait by a tenth, so
 * one longer and one shorter cancel out. Potluck's estimate, like the amounts above.
 */
export const learning = { perStep: 0.1, mostSteps: 5 }

export const limitSteps = (steps: number) =>
  Math.min(learning.mostSteps, Math.max(-learning.mostSteps, steps))

/** Rounded away from where it was, so the first check always moves it by at least a day. */
export function learnDays(days: number, steps: number): number {
  // Tenths of a day as whole numbers, because 10 * 1.1 is a little over 11.
  const tenths = days * (10 + steps * learning.perStep * 10)
  return Math.max(1, steps > 0 ? Math.ceil(tenths / 10) : Math.floor(tenths / 10))
}

/** How many days to wait before checking damp soil again: about a fifth of the usual wait. */
export const recheckDays = (wait: number) => Math.min(7, Math.max(1, Math.round(wait / 5)))

/** A pot from about 5.5 to 8.5 inches wide is the medium one the guide's days are for. */
function sizeRule(mm: number | null): FitRule | undefined {
  if (mm === null) return undefined
  if (mm < 90) return 'SIZE_TINY'
  if (mm < 135) return 'SIZE_SMALL'
  if (mm < 220) return undefined
  return mm < 300 ? 'SIZE_LARGE' : 'SIZE_HUGE'
}

const byWindow = {
  // The side the sun is on, then east or west, then the side it's never on.
  SUNNY: { BESIDE: 'DIRECT', NEAR: 'BRIGHT', AWAY: 'MEDIUM', FAR: 'LOW' },
  SIDE: { BESIDE: 'BRIGHT', NEAR: 'MEDIUM', AWAY: 'LOW', FAR: 'LOW' },
  SHADY: { BESIDE: 'MEDIUM', NEAR: 'LOW', AWAY: 'LOW', FAR: 'LOW' },
} as const

function windowLight({ window, distance }: Light, latitude: number | null): LightLevel | null {
  if (window === 'NONE') return 'LOW'
  if (!window || !distance) return null
  if (window === 'EAST' || window === 'WEST') return byWindow.SIDE[distance]
  // Which of north and south is sunny depends on the half of the world.
  if (latitude === null) return null
  return byWindow[(window === 'SOUTH') === (latitude >= 0) ? 'SUNNY' : 'SHADY'][distance]
}

const dimmest: LightLevel[] = ['LOW', 'MEDIUM', 'BRIGHT', 'DIRECT']

/** How bright a spot is, or null when that isn't known. */
export function lightLevel(light: Light | null, latitude: number | null): LightLevel | null {
  if (!light) return null
  const natural = windowLight(light, latitude)
  const hours = light.growLightHours ?? 0
  const lamp = hours >= 12 ? 'BRIGHT' : hours >= 6 ? 'MEDIUM' : null
  if (!lamp) return natural
  // A few hours of lamp say little about a spot whose window isn't known.
  if (!natural) return lamp === 'BRIGHT' ? lamp : null
  return dimmest.indexOf(lamp) > dimmest.indexOf(natural) ? lamp : natural
}

/** What makes this pot different from the one the guide's days are for. */
export function fitPot(pot: PotFacts, usualMix: SoilMix, latitude: number | null) {
  const by: { rule: FitRule; times: number }[] = []
  const add = (rule: FitRule, times: number = fitRules[rule].times) => by.push({ rule, times })

  const bySize = sizeRule(pot.diameterMm)
  if (bySize) add(bySize)
  if (pot.material === 'TERRACOTTA' || pot.material === 'FABRIC') add(pot.material)
  if (pot.soilMix) {
    const times = fitRules[`MIX_${pot.soilMix}`].times / fitRules[`MIX_${usualMix}`].times
    if (times !== 1) add(`MIX_${pot.soilMix}`, times)
  }
  const level = lightLevel(pot.light, latitude)
  if (level && level !== 'BRIGHT') add(`LIGHT_${level}`)

  if (pot.air?.temperature) add(pot.air.temperature === 'LOW' ? 'AIR_COOL' : 'AIR_WARM')
  if (pot.air?.humidity) add(pot.air.humidity === 'LOW' ? 'AIR_DRY' : 'AIR_HUMID')

  const all = by.reduce((product, { times }) => product * times, 1)
  const times = Math.min(fitLimits.most, Math.max(fitLimits.least, all))
  return { by, times, limited: times !== all }
}
