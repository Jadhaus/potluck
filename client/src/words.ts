import {
  askOn,
  type CareEntry,
  type CareKind,
  type Container,
  type ContainerSummary,
  type Due,
  type JobKind,
  type Location,
  type Person,
  type Placement,
  type Plant,
  type PlantSummary,
  type Pole,
  type SoilMix,
} from '@potluck/shared'
import type { Everything } from './api'

export { askOn }

export const typeWords = {
  POT: 'Pot',
  HANGING_BASKET: 'Hanging basket',
  WINDOW_BOX: 'Window box',
  PLANTER: 'Planter',
  RAISED_BED: 'Raised bed',
  GLASS: 'Glass or jar',
  OTHER: 'Other',
} satisfies Record<ContainerSummary['type'], string>

export const materialWords = {
  TERRACOTTA: 'Terracotta',
  GLAZED_CERAMIC: 'Glazed ceramic',
  PLASTIC: 'Plastic',
  FABRIC: 'Fabric',
  WOOD: 'Wood',
  METAL: 'Metal',
  CONCRETE: 'Concrete',
  GLASS: 'Glass',
  OTHER: 'Other',
} satisfies Record<NonNullable<ContainerSummary['material']>, string>

export const mixWords = {
  STANDARD: 'Regular potting mix',
  MOISTURE: 'Moisture-holding mix',
  CHUNKY: 'Chunky mix, with bark or perlite',
  GRITTY: 'Cactus or succulent mix',
  BARK: 'Orchid bark',
  MOSS: 'Moss',
} satisfies Record<SoilMix, string>

/** Without what's in it: "Chunky mix". */
export const mixName = (mix: SoilMix) => mixWords[mix].split(',')[0]!

export const windowWords = {
  SOUTH: 'South',
  WEST: 'West',
  EAST: 'East',
  NORTH: 'North',
  NONE: 'No window nearby',
} satisfies Record<NonNullable<NonNullable<Container['light']>['window']>, string>

export const unitWords = { in: 'inches', cm: 'cm' }
export type Unit = keyof typeof unitWords
const mmPer = { in: 25.4, cm: 10 } satisfies Record<Unit, number>
const unitKey = 'potluck-unit'

/** The unit last used on this device. Sizes are saved in mm, so people can differ. */
export function savedUnit(): Unit {
  try {
    return localStorage.getItem(unitKey) === 'cm' ? 'cm' : 'in'
  } catch {
    return 'in' // Some browsers block storage.
  }
}
export function saveUnit(unit: Unit) {
  try {
    localStorage.setItem(unitKey, unit)
  } catch {
    // It still works, but isn't remembered.
  }
}
const winterKey = 'potluck-winter-skipped'
/** Whether someone skipped the winter question here, so it isn't asked for every new plant. */
export function winterSkipped(): boolean {
  try {
    return localStorage.getItem(winterKey) !== null
  } catch {
    return false
  }
}
export function skipWinter() {
  try {
    localStorage.setItem(winterKey, 'yes')
  } catch {
    // It'll be asked again.
  }
}
export const toMm = (size: number, unit: Unit) => Math.round(size * mmPer[unit])
export const fromMm = (mm: number, unit: Unit) => Math.round((mm / mmPer[unit]) * 10) / 10
export const sizeWords = (mm: number) =>
  savedUnit() === 'cm' ? `${fromMm(mm, 'cm')} cm` : `${fromMm(mm, 'in')}-inch`

/** Between two sizes, to the nearest half: "2 inches" or "4.5 cm". */
export function gapWords(mm: number): string {
  const count = Math.round((mm / (savedUnit() === 'cm' ? 10 : 25.4)) * 2) / 2
  return `${count} ${savedUnit() === 'cm' ? 'cm' : count === 1 ? 'inch' : 'inches'}`
}

const mlPerCup = 237
const quarters = ['', '¼', '½', '¾']
/**
 * An amount to scoop, rounded: "2½ cups" or "600 ml", for whoever measures pots in inches or cm.
 * Parts of one mix share a unit, picked by how much there is `inAll`.
 */
export function volumeWords(ml: number, unit: Unit, inAll = ml): string {
  if (unit === 'cm') {
    if (ml >= 950) return `${Math.round(ml / 100) / 10} litres`
    const step = ml < 100 ? 10 : 50
    return `${Math.max(step, Math.round(ml / step) * step)} ml`
  }
  const inQuarts = inAll >= 16 * mlPerCup
  const count = ml / mlPerCup / (inQuarts ? 4 : 1)
  const step = count < 2 ? 1 : count < 8 ? 2 : 4
  const inQuarters = Math.max(1, Math.round((count * 4) / step) * step)
  const whole = Math.floor(inQuarters / 4)
  const name = inQuarts ? 'quart' : 'cup'
  return `${whole || ''}${quarters[inQuarters % 4]} ${inQuarters <= 4 ? name : `${name}s`}`
}

export const lowerFirst = (words: string) => words.charAt(0).toLowerCase() + words.slice(1)
const kindOf = ({ type }: ContainerSummary) => (type === 'OTHER' ? 'Container' : typeWords[type])

/** Size and material, for example "6-inch terracotta". Empty when neither is known. */
function build({ material, diameterMm }: ContainerSummary): string {
  const made = material && material !== 'OTHER' ? materialWords[material] : null
  const size = diameterMm ? sizeWords(diameterMm) : null
  return size && made ? `${size} ${lowerFirst(made)}` : (size ?? made ?? '')
}

/** For example "6-inch terracotta pot". Many pots can share it: see nameAll. */
export function describeContainer(container: ContainerSummary): string {
  const built = build(container)
  return built ? `${built} ${lowerFirst(kindOf(container))}` : kindOf(container)
}

export const plantName = (plant: PlantSummary) => plant.nickname ?? plant.species ?? 'Plant'

export const locationWords = ({ name, environment }: Location) =>
  environment === 'OUTDOOR' ? `${name} (outdoors)` : name

export function placementWords({ kind, container, location }: Placement): string {
  if (container) return container.name ?? describeContainer(container)
  const where = kind === 'WATER' ? 'In water' : 'In the ground'
  return location ? `${where}, ${locationWords(location)}` : where
}

/** "1 of 2", "2 of 2" for each word that appears more than once. */
function ties(words: string[]): (string | undefined)[] {
  const seen = new Map<string, number>()
  return words.map((word) => {
    const total = words.filter((other) => other === word).length
    const nth = (seen.get(word) ?? 0) + 1
    seen.set(word, nth)
    return total > 1 ? `${nth} of ${total}` : undefined
  })
}

const withExtras = (name: string, extras: (string | undefined)[]) => {
  const known = extras.filter(Boolean)
  return known.length > 0 ? `${name} (${known.join(', ')})` : name
}

/**
 * Gives everything a different name. Where names match, it adds the first hints that differ,
 * and a number when nothing does.
 */
function tellApart(items: Alike[]): Map<string, string> {
  return new Map(
    findExtras(items).map(({ id, name, extras }) => [id, withExtras(name, extras)]),
  )
}

/** The same, but keeping what was added apart from the name, so it can go on a line of its own. */
export const tellApartBelow = (items: Alike[]) =>
  new Map(findExtras(items).map(({ id, name, extras }) => [id, { name, extra: extras.join(', ') }]))

interface Alike {
  id: string
  name: string
  extras?: string[]
  hints: string[]
}

function findExtras(items: Alike[]): { id: string; name: string; extras: string[] }[] {
  let named = items.map((item) => ({ ...item, extras: item.extras ?? [] }))
  const label = (item: (typeof named)[number]) => withExtras(item.name, item.extras)
  const steps = Math.max(0, ...items.map((item) => item.hints.length))
  for (let step = 0; step < steps; step++) {
    const before = named
    named = before.map((item) => {
      const hint = item.hints[step]
      const alike = before.filter((other) => label(other) === label(item))
      const helps = alike.some((other) => other.hints[step] !== hint)
      return hint && helps ? { ...item, extras: [...item.extras, hint] } : item
    })
  }
  const numbers = ties(named.map(label))
  return named.map(({ id, name, extras }, i) => ({
    id,
    name,
    extras: [...extras, numbers[i]].filter((extra) => extra !== undefined),
  }))
}

export function listPlants(plants: PlantSummary[]): string {
  const [first, second] = plants.map(plantName)
  if (!first) return ''
  if (!second) return first
  return plants.length === 2 ? `${first} and ${second}` : `${first} and ${plants.length - 1} more`
}

/** Oldest first, as on the pot's card. */
export const plantsIn = (id: string, plants: Plant[]) =>
  plants.filter((plant) => plant.placement?.container?.id === id)

/** An unnamed pot goes by what's in it, or by where it is when it's empty. */
function potName(container: Container, plants: Plant[]): { name: string; extras?: string[] } {
  if (container.name) return { name: container.name }
  const inside = listPlants(plantsIn(container.id, plants))
  if (inside) return { name: `${kindOf(container)} with ${inside}` }
  if (container.location) {
    return { name: `Empty ${lowerFirst(kindOf(container))}`, extras: [container.location.name] }
  }
  return { name: `Empty ${lowerFirst(describeContainer(container))}` }
}

const alikePots = ({ containers, plants }: Everything): Alike[] =>
  containers.map((container) => ({
    id: container.id,
    ...potName(container, plants),
    hints: [
      container.location?.name ?? '',
      build(container),
      container.name ? listPlants(plantsIn(container.id, plants)) : '',
    ],
  }))
const alikePlants = ({ plants }: Everything): Alike[] =>
  plants.map((plant) => {
    const { container, kind, location } = plant.placement ?? {}
    const potless = kind === 'WATER' ? 'in water' : 'in the ground'
    return {
      id: plant.id,
      name: plantName(plant),
      hints: [
        (plant.nickname && plant.species) || '',
        container ? (container.name ?? '') : kind ? potless : '',
        location?.name ?? '',
        container ? build(container) : '',
      ],
    }
  })

/** A different name for every pot and every plant, by id. */
export const nameAll = (everything: Everything) => ({
  pots: tellApart(alikePots(everything)),
  plants: tellApart(alikePlants(everything)),
})

/**
 * For the title of its own details, where the line below already says its room and size. `tie` is
 * the "1 of 2" that nothing else says.
 */
export function titleOf(id: string, everything: Everything): { name: string; tie: string | undefined } {
  const alike = [alikePots(everything), alikePlants(everything)].find((all) => all.some((one) => one.id === id)) ?? []
  const { name, extras = [] } = alike.find((one) => one.id === id) ?? { name: '' }
  const last = findExtras(alike).find((one) => one.id === id)?.extras.at(-1)
  return { name: withExtras(name, extras), tie: last && /^\d+ of \d+$/.test(last) ? last : undefined }
}

/** What a pot is and where, leaving out what its name in nameAll already says. */
export function potFacts(container: Container, plants: Plant[]): string[] {
  const byRoom = !container.name && plantsIn(container.id, plants).length === 0
  const { location } = container
  const plain = !build(container) && (!container.name || container.type === 'POT')
  return [
    !plain && !(byRoom && !location) && describeContainer(container),
    location && !(byRoom && location.environment === 'INDOOR') && locationWords(location),
  ].filter((fact) => typeof fact === 'string')
}

/** "24-inch moss pole", or just "moss pole". */
const poleWords = ({ heightMm }: Pole) =>
  heightMm ? `${sizeWords(heightMm)} moss pole` : 'moss pole'

/** Everything known about a pot, on its card and in its details. */
export const potDetails = (container: Container, plants: Plant[]): string =>
  [
    ...potFacts(container, plants),
    // Their own words only when nothing says what kind it is, because they'd repeat it.
    container.recipe?.name ?? (container.soilMix ? mixName(container.soilMix) : container.soil),
    container.light?.window &&
      (container.light.window === 'NONE'
        ? windowWords.NONE
        : `${windowWords[container.light.window]} window`),
    container.light?.growLightHours && 'Grow light',
    container.pole && capital(poleWords(container.pole)),
    container.hasDrainage === false && 'No drainage',
  ]
    .filter(Boolean)
    .join('\u00a0· ')

/** Where a plant went, as in "Basil moved to the pot with Fern". */
export function towards({ kind, container }: Placement, before: Everything): string {
  if (!container) return kind === 'WATER' ? 'to water' : 'to the ground'
  // Its name before the move, so the plant that just moved isn't part of it.
  const name = nameAll(before).pots.get(container.id) ?? describeContainer(container)
  return container.name ? `to ${name}` : `to the ${lowerFirst(name)}`
}

/**
 * A place in a plant's past. A pot's contents have changed since, so what's in it goes by
 * "now" and isn't its name.
 */
export function pastPlace(
  stay: Pick<Placement, 'container' | 'kind' | 'location'>,
  plantId: string,
  { containers, plants }: Everything,
) {
  const { container, kind, location } = stay
  const room = location && locationWords(location)
  if (!container) {
    return { name: kind === 'WATER' ? 'In water' : 'In the ground', facts: room ? [room] : [] }
  }
  const sameWords = ties(
    containers.map((other) =>
      JSON.stringify([
        other.name,
        describeContainer(other),
        other.location?.id,
        listPlants(plantsIn(other.id, plants)),
      ]),
    ),
  )
  const inside = plantsIn(container.id, plants)
  const now = inside.some((plant) => plant.id === plantId)
    ? 'Its pot now'
    : inside.length > 0
      ? `Now with ${listPlants(inside)}`
      : 'Now empty'
  const index = containers.findIndex((other) => other.id === container.id)
  return {
    name: withExtras(container.name ?? describeContainer(container), [sameWords[index]]),
    facts: [container.name && describeContainer(container), room, index >= 0 && now].filter(
      (fact) => typeof fact === 'string',
    ),
  }
}

/** A YYYY-MM-DD day in the reader's own style, without shifting it by time zone. */
export const dayWords = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  })

/** Whole days from then until today. */
export const daysSince = (day: string) => -daysTo(day)
const daysTo = (day: string) => Math.round((Date.parse(day) - Date.parse(today())) / (24 * 60 * 60 * 1000))
const nearDays = 180

/** The same, without the year when it's close enough to go without saying. */
export const nearDay = (day: string) =>
  Math.abs(daysTo(day)) > nearDays
    ? dayWords(day)
    : new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })

export const careWords = {
  WATER: 'Watered',
  FERTILIZE: 'Fertilized',
  FLUSH: 'Flushed the soil',
  FRESH_SOIL: 'Changed the soil',
  ROTATE: 'Rotated',
  PRUNE: 'Pruned',
  CLEAN_LEAVES: 'Cleaned the leaves',
  MIST: 'Misted',
  WET_POLE: 'Wetted the moss pole',
  TIE_IN: 'Tied in new growth',
  EXTEND_POLE: 'Extended the moss pole',
  CUSTOM: 'Something else',
} satisfies Record<CareKind, string>

export const careName = ({ kind, customName }: Pick<CareEntry, 'kind' | 'customName'>) =>
  customName ?? careWords[kind]

/** "today", "3 days ago", or the date once counting days stops helping. */
export function agoWords(day: string): string {
  const days = -daysTo(day)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return days < 14 ? `${days} days ago` : `on ${nearDay(day)}`
}

/** "2 hours ago" for care logged on the day it was done, and the day for any other. */
export function sinceWords({ on, loggedAt }: Pick<CareEntry, 'on' | 'loggedAt'>): string {
  const time = new Date(loggedAt)
  if (on !== today() || dayOf(time) !== on) return agoWords(on)
  const minutes = Math.floor((Date.now() - time.getTime()) / 60_000)
  if (minutes < 1) return 'just now'
  const [count, unit] = minutes < 60 ? [minutes, 'minute'] : [Math.floor(minutes / 60), 'hour']
  return `${count} ${unit}${count === 1 ? '' : 's'} ago`
}

/** "by Sam, with Claude", so it's clear a chat logged it. */
export const byWords = (entry: Pick<CareEntry, 'by' | 'withClaude' | 'bySitter' | 'inHomeAssistant'>) =>
  [
    entry.by && `by ${entry.by.name}`,
    entry.withClaude && 'with Claude',
    entry.bySitter && 'by the plant sitter',
    entry.inHomeAssistant && 'in Home Assistant',
  ]
    .filter(Boolean)
    .join(', ')

const doneTo = (kind: CareKind) => (kind === 'FERTILIZE' ? 'fertilized' : 'watered')

/** "Watered 2 hours ago by Sam", without a name when it was me or isn't known. */
export const recentWords = (entry: CareEntry, me: Person | null) =>
  `${capital(doneTo(entry.kind))} ${sinceWords(entry)}${entry.bySitter ? ' by the plant sitter' : entry.by && entry.by.id !== me?.id ? ` by ${entry.by.name}` : ''}`

/** "Sam already watered it 2 hours ago." */
export function alreadyWords(entry: CareEntry, me: Person | null): string {
  const done = `already ${doneTo(entry.kind)}`
  const since = sinceWords(entry)
  if (entry.bySitter) return `The plant sitter ${done} it ${since}.`
  if (!entry.by) return `It was ${done} ${since}.`
  return `${entry.by.id === me?.id ? 'You' : entry.by.name} ${done} it ${since}.`
}

const jobWords = {
  WATER: ['Water', 'Ready for water'],
  FERTILIZE: ['Fertilize', 'Ready for fertilizer'],
  CHANGE_WATER: ['Change the water', 'Ready for fresh water'],
  WET_POLE: ['Wet the pole', 'Time to wet the pole'],
  TIE_IN: ['Tie in new growth', 'Time to tie in new growth'],
  EXTEND_POLE: ['Extend the pole', 'Time to extend the pole'],
} satisfies Record<JobKind, [string, string]>
/** Only these ever pause. */
const pausedWords: Partial<Record<JobKind, string>> = {
  FERTILIZE: 'Fertilizer',
  TIE_IN: 'Tying in',
  EXTEND_POLE: 'Extending the pole',
}

const checkWords = ['Check the soil', 'Check the soil'] as const

export const every = (days: number) => (days === 1 ? 'every day' : `every ${days} days`)
export const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/**
 * "Water in about 3 days", then "Ready for water". Never that it's late. `more` is what to check
 * or use on the day, such as " if the surface is dry".
 */
export function careStatus(due: Extract<Due, { on: string }>, job: JobKind, more = '') {
  const { paused, postponed } = due
  const on = askOn(due)
  const days = daysTo(on)
  const [verb, ready] = postponed?.damp ? checkWords : jobWords[job]
  if (paused && days > 0) return `${pausedWords[job] ?? verb} is paused for winter, back around ${nearDay(on)}`
  if (days < 0) return `${ready}${more}`
  if (days === 0) return `${verb} today${more}`
  if (days === 1) return `${verb} tomorrow`
  return days < 14 ? `${verb} in about ${days} days` : `${verb} around ${nearDay(on)}`
}

/** The same day without the job's name, for under a heading that has it. */
export function whenWords(due: Extract<Due, { on: string }>): string {
  const on = askOn(due)
  const days = daysTo(on)
  if (due.paused && days > 0) return 'Paused for winter'
  if (days < 0) return 'Ready'
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  return days < 14 ? `In about ${days} days` : `Around ${nearDay(on)}`
}

/** The latest of each kind, newest first, as in "Watered 3 days ago". Custom care is only in the list. */
export function lastCare(care: CareEntry[]): string[] {
  const latest = new Map<CareKind, CareEntry>()
  for (const entry of care) {
    if (entry.kind !== 'CUSTOM' && !latest.has(entry.kind)) latest.set(entry.kind, entry)
  }
  return [...latest.values()].map((entry) => `${careWords[entry.kind]} ${agoWords(entry.on)}`)
}

/** Adds a number to any that would read the same. */
export const numbered = (labels: string[]) =>
  labels.map((label, i) =>
    labels.indexOf(label) === labels.lastIndexOf(label) ? label : `${label}, number ${i + 1}`,
  )

/** "Since Mar 1, 2026", or both ends once it's over. */
export const stayWords = ({ startedOn, endedOn }: Pick<Placement, 'startedOn' | 'endedOn'>) =>
  endedOn ? `${dayWords(startedOn)} to ${dayWords(endedOn)}` : `Since ${dayWords(startedOn)}`

/** Today where the person is, as YYYY-MM-DD. */
export const today = () => dayOf(new Date())

function dayOf(time: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())}`
}

const signed = (n: number) => String(n).replace('-', '\u2212')
const celsius = (f: number) => Math.round(((f - 32) * 5) / 9)
/** For example "55 °F (13 °C)" or "65 to 80 °F (18 to 27 °C)". */
export function degrees(from: number, to?: number): string {
  const range = (a: number, b?: number) => (b === undefined ? signed(a) : `${signed(a)} to ${signed(b)}`)
  return `${range(from, to)}\u00a0°F (${range(celsius(from), to === undefined ? undefined : celsius(to))}\u00a0°C)`
}
