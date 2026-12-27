import type {
  CareEntry as ApiCareEntry,
  Container as ApiContainer,
  ContainerDetail,
  ContainerSummary,
  Location as ApiLocation,
  Placement as ApiPlacement,
  Plant as ApiPlant,
  PlantDetail,
  PlantSummary,
} from '@potluck/shared'
import type { CareEntry, Container, Location, Plant, Prisma } from '../generated/prisma/client.js'

const newestFirst = [
  { startedOn: 'desc' },
  { createdAt: 'desc' },
] satisfies Prisma.PlacementOrderByWithRelationInput[]

const placementInclude = {
  container: { include: { location: true } },
  location: true,
} satisfies Prisma.PlacementInclude

export const careNewestFirst = [
  { doneOn: 'desc' },
  { createdAt: 'desc' },
] satisfies Prisma.CareEntryOrderByWithRelationInput[]
export const careInclude = {
  container: { include: { location: true } },
} satisfies Prisma.CareEntryInclude

const care = {
  where: { kind: 'WATER' },
  orderBy: careNewestFirst,
  take: 1,
  include: careInclude,
} satisfies Prisma.Container$careArgs

export const plantInclude = {
  placements: { orderBy: newestFirst, include: placementInclude },
} satisfies Prisma.PlantInclude

export const containerInclude = {
  care,
  location: true,
  placements: { where: { endedOn: null }, orderBy: newestFirst, include: { plant: true } },
} satisfies Prisma.ContainerInclude

export const containerDetailInclude = {
  care,
  location: true,
  placements: { orderBy: newestFirst, include: { plant: true } },
} satisfies Prisma.ContainerInclude

type PlacementRow = Prisma.PlacementGetPayload<{ include: typeof placementInclude }>
type PlantRow = Prisma.PlantGetPayload<{ include: typeof plantInclude }>
type ContainerRow = Prisma.ContainerGetPayload<{ include: typeof containerInclude }>

/** Prisma gives a date column as midnight UTC. */
const toDay = (date: Date) => date.toISOString().slice(0, 10)
export const fromDay = (day: string) => new Date(`${day}T00:00:00Z`)

export const toLocation = ({ id, name, environment }: Location): ApiLocation => ({
  id,
  name,
  environment,
})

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

type CareRow = CareEntry & { container: (Container & { location: Location | null }) | null }
export const toCareEntry = (row: CareRow): ApiCareEntry => ({
  id: row.id,
  kind: row.kind,
  container: row.container && toContainerSummary(row.container),
  on: toDay(row.doneOn),
  amountMl: row.amountMl,
  customName: row.customName,
  notes: row.notes,
})
const lastWatering = ([latest]: CareRow[]) => (latest ? toCareEntry(latest) : null)

const toStay = (row: { startedOn: Date; endedOn: Date | null }) => ({
  startedOn: toDay(row.startedOn),
  endedOn: row.endedOn && toDay(row.endedOn),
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

/** `care` is newest first, and only needed for a plant with no pot. */
export function toPlant(row: PlantRow, care: CareRow[]): ApiPlant {
  const current = row.placements.find((placement) => placement.endedOn === null)
  return {
    ...toPlantSummary(row),
    placement: current ? toPlacement(current) : null,
    lastWatering: current?.containerId
      ? null
      : lastWatering(care.filter((entry) => entry.kind === 'WATER')),
  }
}

export const toPlantDetail = (row: PlantRow, care: CareRow[]): PlantDetail => ({
  ...toPlant(row, care),
  history: row.placements.map(toPlacement),
  care: care.map(toCareEntry),
})

export const toContainer = (row: ContainerRow): ApiContainer => ({
  ...toContainerSummary(row),
  heightMm: row.heightMm,
  hasDrainage: row.hasDrainage,
  soil: row.soil,
  hasMossPole: row.hasMossPole,
  plants: row.placements
    .filter((placement) => placement.endedOn === null)
    .map((placement) => toPlantSummary(placement.plant)),
  lastWatering: lastWatering(row.care),
})

export const toContainerDetail = (row: ContainerRow, care: CareRow[]): ContainerDetail => ({
  ...toContainer(row),
  history: row.placements.map((placement) => ({
    id: placement.id,
    plant: toPlantSummary(placement.plant),
    ...toStay(placement),
  })),
  care: care.map(toCareEntry),
})
