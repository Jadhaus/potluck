import {
  cuttingDryness,
  fitPot,
  houseplant,
  isGuideKey,
  learnDays,
  mediumGuide,
  poleDays,
  poleJobs,
  scheduleKinds,
  wateringKinds,
  type Air,
  type CareEntry as ApiCareEntry,
  type Container as ApiContainer,
  type ContainerDetail,
  type ContainerSummary,
  type Location as ApiLocation,
  type NextCare,
  type Photo as ApiPhoto,
  type Placement as ApiPlacement,
  type Pole as ApiPole,
  type Problem as ApiProblem,
  type Plant as ApiPlant,
  type PlantDetail,
  type PlantSummary,
  type PropagationMedium,
  type Propagation as ApiPropagation,
  type Follows,
  type Schedule as ApiSchedule,
  type Season,
  type ScheduleKind,
  type ScheduleNumbers,
} from '@potluck/shared'
import type { Container, Location, Photo, Placement, Plant, Prisma, Propagation, RoomSensor, Schedule } from '../generated/prisma/client.js'
import type { Growth } from './due.js'
import { growthNow } from './growth.js'
import { nextForProblem } from './treating.js'
import type { SoilChecks } from './soil.js'

const newestFirst = [
  { startedOn: 'desc' },
  { createdAt: 'desc' },
] satisfies Prisma.PlacementOrderByWithRelationInput[]

export const photosNewestFirst = [
  { takenOn: 'desc' },
  { createdAt: 'desc' },
] satisfies Prisma.PhotoOrderByWithRelationInput[]

/** The plants in a pot now, for whether it only has cuttings in it. */
export const togetherInclude = {
  where: { endedOn: null },
  select: { plant: { select: { propagation: true } } },
} satisfies Prisma.Container$placementsArgs

/** A room with what its sensors say, which changes dates. */
export const roomInclude = { include: { sensors: true } } satisfies Prisma.Container$locationArgs

const placementInclude = {
  container: { include: { location: roomInclude, placements: togetherInclude } },
  location: roomInclude,
} satisfies Prisma.PlacementInclude

export const careNewestFirst = [
  { doneOn: 'desc' },
  { createdAt: 'desc' },
] satisfies Prisma.CareEntryOrderByWithRelationInput[]
export const careInclude = {
  container: { include: { location: true } },
  doneBy: { select: { id: true, name: true } },
} satisfies Prisma.CareEntryInclude

export const isWatering = { kind: { in: [...wateringKinds] } } satisfies Prisma.CareEntryWhereInput

const care = {
  where: isWatering,
  orderBy: careNewestFirst,
  take: 1,
  include: careInclude,
} satisfies Prisma.Container$careArgs

export const plantInclude = {
  placements: { orderBy: newestFirst, include: placementInclude },
  schedules: true,
  photos: { orderBy: photosNewestFirst, take: 1 },
  owner: true,
  propagation: true,
  parents: { include: { parent: true }, orderBy: { parentId: 'asc' } },
  problems: {
    orderBy: [{ foundOn: 'desc' }, { createdAt: 'desc' }],
    include: {
      treatments: { orderBy: { doneOn: 'desc' }, include: { doneBy: { select: { id: true, name: true } } } },
    },
  },
} satisfies Prisma.PlantInclude

const pole = { include: { schedules: true } } satisfies Prisma.Container$poleArgs
const recipe = { select: { id: true, name: true } } satisfies Prisma.Container$recipeArgs

export const containerInclude = {
  care,
  pole,
  recipe,
  location: roomInclude,
  placements: { where: { endedOn: null }, orderBy: newestFirst, include: { plant: true } },
} satisfies Prisma.ContainerInclude

export const containerDetailInclude = {
  care,
  pole,
  recipe,
  location: roomInclude,
  placements: { orderBy: newestFirst, include: { plant: true } },
} satisfies Prisma.ContainerInclude

type PlacementRow = Prisma.PlacementGetPayload<{ include: typeof placementInclude }>
type PlantRow = Prisma.PlantGetPayload<{ include: typeof plantInclude }>
type ContainerRow = Prisma.ContainerGetPayload<{ include: typeof containerInclude }>

/** Prisma gives a date column as midnight UTC. */
export const toDay = (date: Date) => date.toISOString().slice(0, 10)
export const fromDay = (day: string) => new Date(`${day}T00:00:00Z`)

type Room = Location & { sensors?: RoomSensor[] }

const dayMs = 24 * 60 * 60 * 1000
/** Whether a sensor said something lately. An old reading says nothing about the room now. */
export const isWorking = ({ readAt }: RoomSensor) => readAt !== null && Date.now() - readAt.getTime() < dayMs

/** What a room's sensors say, or nothing if none works. Outdoors, the weather decides (#34). */
export function toAir({ environment, sensors = [] }: Room): Air | undefined {
  if (environment === 'OUTDOOR') return undefined
  const read = (kind: RoomSensor['kind']) => {
    const sensor = sensors.find((one) => one.kind === kind)
    if (!sensor || sensor.now === null || !isWorking(sensor)) return null
    const { now, average, low, level } = sensor
    return { now, average, low, level }
  }
  const air = { temperature: read('TEMPERATURE'), humidity: read('HUMIDITY') }
  return air.temperature || air.humidity ? air : undefined
}

export function toLocation(room: Room): ApiLocation {
  const { id, name, environment } = room
  const air = toAir(room)
  return { id, name, environment, ...(air && { air }) }
}

const toPlantSummary = ({ id, nickname, species }: Plant): PlantSummary => ({
  id,
  nickname,
  species,
})

const toContainerSummary = (row: Container & { location: Location | null }): ContainerSummary => ({
  id: row.id,
  name: row.name,
  type: row.type,
  material: row.material,
  diameterMm: row.diameterMm,
  location: row.location && toLocation(row.location),
})

export const toPhoto = ({ id, takenOn, width, height }: Photo): ApiPhoto => ({
  id,
  on: toDay(takenOn),
  width,
  height,
})

type CareRow = Prisma.CareEntryGetPayload<{ include: typeof careInclude }>
export const toCareEntry = (row: CareRow): ApiCareEntry => ({
  id: row.id,
  kind: row.kind,
  container: row.container && toContainerSummary(row.container),
  on: toDay(row.doneOn),
  amountMl: row.amountMl,
  customName: row.customName,
  notes: row.notes,
  loggedAt: row.createdAt.toISOString(),
  by: row.doneBy,
  withClaude: row.source === 'ASSISTANT',
  ...(row.source === 'SITTER' && { bySitter: true }),
  ...(row.source === 'HOME_ASSISTANT' && { inHomeAssistant: true }),
})
const lastWatering = ([latest]: CareRow[]) => (latest ? toCareEntry(latest) : null)

const toStay = (row: Pick<Placement, 'startedOn' | 'endedOn' | 'source'>) => ({
  startedOn: toDay(row.startedOn),
  endedOn: row.endedOn && toDay(row.endedOn),
  withClaude: row.source === 'ASSISTANT',
})

function toPlacement(row: PlacementRow): ApiPlacement {
  const location = row.container ? row.container.location : row.location
  return {
    id: row.id,
    kind: row.kind,
    container: row.container && toContainerSummary(row.container),
    location: location && toLocation(location),
    ...toStay(row),
  }
}

function fromGuide(key: string | null, kind: ScheduleKind): ScheduleNumbers | null {
  const entry = isGuideKey(key) ? houseplant(key) : undefined
  if (!entry || kind === 'CHANGE_WATER') return null
  const { water, winterWater, fertilizer, winterFertilizer } = entry
  const [growing, winter] = kind === 'WATER' ? [water, winterWater] : [fertilizer, winterFertilizer]
  return { days: growing.days, winterDays: winter.days, pausesInWinter: winter.days === null }
}

const toLight = ({ window, windowDistance, growLightHours }: Container) =>
  window || growLightHours ? { window, distance: windowDistance, growLightHours } : null

type PoleRow = Prisma.MossPoleGetPayload<typeof pole>
export function toPole({ material, heightMm, addedOn, schedules }: PoleRow): ApiPole {
  const daysFor = (job: (typeof poleJobs)[number]) => {
    const own = schedules.find(({ kind }) => kind === job)
    return own ? own.days : poleDays(job, material)
  }
  return {
    material,
    heightMm,
    addedOn: addedOn && toDay(addedOn),
    days: {
      WET_POLE: daysFor('WET_POLE'),
      TIE_IN: daysFor('TIE_IN'),
      EXTEND_POLE: daysFor('EXTEND_POLE'),
    },
    own: poleJobs.filter((job) => schedules.some(({ kind }) => kind === job)),
  }
}

type Pot = Container & { location: Room | null }

/** The guide's watering days, made to fit the pot it's in, its soil, its light, its room and what soil checks found. */
function fitted(
  key: string | null,
  pot: Pot | null | undefined,
  season: Season | null,
  learned: number,
) {
  const usual = fromGuide(key, 'WATER')
  // Outdoors has no dates (#34), and a window says nothing about it.
  if (!usual || !isGuideKey(key) || !pot || pot.location?.environment === 'OUTDOOR') return null
  const latitude = season?.kind === 'DAY_LENGTH' ? season.latitude : null
  const air = pot.location ? toAir(pot.location) : undefined
  const levels = air && { temperature: air.temperature?.level ?? null, humidity: air.humidity?.level ?? null }
  const facts = { ...pot, light: toLight(pot), air: levels }
  const { by, times, limited } = fitPot(facts, houseplant(key)?.mix ?? 'STANDARD', latitude)
  if (by.length === 0 && learned === 0) return null
  const change = (days: number) => {
    const forPot = Math.max(1, Math.round(days * times))
    return learned === 0 ? forPot : learnDays(forPot, learned)
  }
  const numbers: ScheduleNumbers = {
    ...usual,
    days: change(usual.days),
    winterDays: usual.winterDays && change(usual.winterDays),
  }
  return { numbers, fit: { usual, by, limited, learned } }
}

interface Stay {
  kind: Placement['kind']
  container: { placements: { plant: { propagation: Propagation | null } }[] } | null
}

/**
 * What a cutting grows in, while that decides its care. Null for any other plant, and for one that
 * shares its pot with a grown plant: that needs the usual care more than the cutting needs its own.
 */
export function mediumOf(propagation: Propagation | null, stay: Stay | undefined): PropagationMedium | null {
  if (!propagation || propagation.pottedOn || !stay) return null
  if (stay.kind === 'WATER') return 'WATER'
  const together = stay.container?.placements ?? []
  const allCuttings = together.every(({ plant }) => plant.propagation && !plant.propagation.pottedOn)
  return allCuttings ? propagation.medium : null
}

/** Whether a pot is a jar of cuttings: its water is changed, and there's no soil. */
export const isJar = (stay: Stay) =>
  stay.container !== null &&
  stay.container.placements.length > 0 &&
  stay.container.placements.every(({ plant }) => mediumOf(plant.propagation, stay) === 'WATER')

/** How the soil should feel before this plant is watered, such as "the top 2 inches are dry". */
export function drynessOf(plant: { guide: string | null; propagation: Propagation | null }, stay: Stay, winterNow = false) {
  if (mediumOf(plant.propagation, stay)) return cuttingDryness.when
  const guide = isGuideKey(plant.guide) ? houseplant(plant.guide) : undefined
  return ((winterNow && guide?.winterDryness) || guide?.dryness)?.when
}

/** A cutting's numbers. It has no use for fertilizer until it has roots and a pot. */
function fromMedium(medium: PropagationMedium, kind: ScheduleKind): ScheduleNumbers | null {
  const days = mediumGuide[medium]?.days
  const changes = kind === 'CHANGE_WATER'
  if (!days || kind === 'FERTILIZE' || changes !== (medium === 'WATER')) return null
  return { days, winterDays: null, pausesInWinter: false }
}

/** The numbers in use and whose they are. A person's own always win over the guide's. */
export function toSchedule(
  plant: { guide: string | null; schedules: Schedule[] },
  /** The pot it's in now, if any. */
  pot: Pot | null | undefined,
  season: Season | null,
  /** From the pot's soil checks. */
  learned: number,
  /** From mediumOf. */
  medium: PropagationMedium | null,
) {
  const fit = medium || plant.schedules.some(({ kind }) => kind === 'WATER')
    ? null
    : fitted(plant.guide, pot, season, learned)
  const all = scheduleKinds.map((kind) => {
    const own = plant.schedules.find((row) => row.kind === kind)
    if (medium && kind === 'FERTILIZE') return { kind, numbers: null, follows: 'MEDIUM' as const }
    if (own) {
      const { days, winterDays, pausesInWinter } = own
      return days === null
        ? { kind, numbers: null, follows: 'OFF' as const }
        : { kind, numbers: { days, winterDays, pausesInWinter }, follows: 'OWN' as const }
    }
    if (medium) {
      const numbers = fromMedium(medium, kind)
      return { kind, numbers, follows: numbers && ('MEDIUM' as const) }
    }
    const numbers = (kind === 'WATER' && fit?.numbers) || fromGuide(plant.guide, kind)
    return { kind, numbers, follows: numbers && ('GUIDE' as const) }
  })
  return {
    schedule: Object.fromEntries(all.map(({ kind, numbers }) => [kind, numbers])) as ApiSchedule,
    follows: Object.fromEntries(all.map(({ kind, follows }) => [kind, follows])) as Follows,
    fit: fit?.fit ?? null,
  }
}

const toPropagation = (row: Propagation): ApiPropagation => ({
  method: row.method,
  medium: row.medium,
  startedOn: toDay(row.startedOn),
  rootedOn: row.rootedOn && toDay(row.rootedOn),
  readyOn: row.readyOn && toDay(row.readyOn),
  pottedOn: row.pottedOn && toDay(row.pottedOn),
})

type ProblemRow = PlantRow['problems'][number]
/** A plant that's gone keeps its problems, and needs nothing for them. */
const toProblem = (row: ProblemRow, gone: boolean): ApiProblem => ({
  id: row.id,
  kind: row.kind,
  name: row.name,
  on: toDay(row.foundOn),
  notes: row.notes,
  treatment: row.treatment,
  everyDays: row.everyDays,
  times: row.times,
  apart: row.apart,
  treatments: row.treatments.map(({ id, doneOn, doneBy }) => ({ id, on: toDay(doneOn), by: doneBy })),
  nearbyOn: row.nearbyOn && toDay(row.nearbyOn),
  ended: row.outcome && row.endedOn && { how: row.outcome, on: toDay(row.endedOn) },
  next: gone ? null : nextForProblem(row),
})

/** The last time someone looked for new growth. */
export const toGrowth = ({ growthOn, growing }: { growthOn: Date | null; growing: boolean | null }): Growth | null =>
  growthOn && growing !== null ? { on: toDay(growthOn), growing } : null

type Next = NextCare | undefined

/** `care` is newest first, and only needed for a plant with no pot. */
export function toPlant(
  row: PlantRow,
  care: CareRow[],
  next: Next,
  season: Season | null,
  checks: SoilChecks,
): ApiPlant {
  const current = row.placements.find((placement) => placement.endedOn === null)
  const learned = checks.get(current?.containerId ?? '')?.learned ?? 0
  const scheduled = toSchedule(row, current?.container, season, learned, mediumOf(row.propagation, current))
  // No dates outdoors, and none that change with winter in water.
  const { WATER, FERTILIZE } = scheduled.schedule
  const inside =
    current?.container && (current.container.location?.environment ?? 'INDOOR') === 'INDOOR' && !row.ending
  return {
    ...toPlantSummary(row),
    placement: current ? toPlacement(current) : null,
    lastWatering: current?.containerId
      ? null
      : lastWatering(care.filter(({ kind }) => isWatering.kind.in.some((one) => one === kind))),
    // One this version doesn't know is the same as none.
    guide: isGuideKey(row.guide) ? row.guide : null,
    photo: row.photos[0] ? toPhoto(row.photos[0]) : null,
    photoMonths: row.photoMonths,
    // Nobody would see the plant's jobs as theirs once its owner is gone.
    owner: row.owner && !row.owner.removedAt ? { id: row.owner.id, name: row.owner.name } : null,
    propagation: row.propagation && toPropagation(row.propagation),
    problems: row.problems.map((problem) => toProblem(problem, row.ending !== null)),
    parents: row.parents.map(({ parent }) => toPlantSummary(parent)),
    ended:
      row.ending && row.endedOn
        ? { how: row.ending, on: toDay(row.endedOn), cause: row.endingCause, notes: row.endingNotes }
        : null,
    ...scheduled,
    growth: inside ? growthNow(toGrowth(row), [WATER, FERTILIZE], season, toDay(new Date())) : null,
    next: next ?? null,
  }
}

export const toPlantDetail = (
  row: PlantRow,
  care: CareRow[],
  next: Next,
  season: Season | null,
  checks: SoilChecks,
  photos: Photo[],
): PlantDetail => ({
  ...toPlant(row, care, next, season, checks),
  photos: photos.map(toPhoto),
  history: row.placements.map(toPlacement),
  care: care.map(toCareEntry),
})

export const toContainer = (row: ContainerRow, next: Next): ApiContainer => ({
  ...toContainerSummary(row),
  heightMm: row.heightMm,
  hasDrainage: row.hasDrainage,
  soilMix: row.soilMix,
  recipe: row.recipe,
  soil: row.soil,
  light: toLight(row),
  pole: row.pole && toPole(row.pole),
  plants: row.placements
    .filter((placement) => placement.endedOn === null)
    .map((placement) => toPlantSummary(placement.plant)),
  lastWatering: lastWatering(row.care),
  next: next ?? null,
})

export const toContainerDetail = (
  row: ContainerRow,
  care: CareRow[],
  next: Next,
): ContainerDetail => ({
  ...toContainer(row, next),
  history: row.placements.map((placement) => ({
    id: placement.id,
    plant: toPlantSummary(placement.plant),
    ...toStay(placement),
  })),
  care: care.map(toCareEntry),
})
