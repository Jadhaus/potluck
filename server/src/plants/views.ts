import type { Container, ContainerDetail, Plant, PlantDetail } from '@potluck/shared'
import type { Prisma } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { careOfPlant, containerCare, lastWateringOf } from './care.js'
import { nextCare } from './next.js'
import { readSeason } from './schedule.js'
import { readSoilChecks } from './soil.js'
import {
  containerDetailInclude,
  containerInclude,
  photosNewestFirst,
  plantInclude,
  toContainer,
  toContainerDetail,
  toPlant,
  toPlantDetail,
} from './serialize.js'

export async function listContainers(database: Database): Promise<Container[]> {
  const [containers, next] = await Promise.all([
    database.container.findMany({ orderBy: { createdAt: 'asc' }, include: containerInclude }),
    nextCare(database),
  ])
  return containers.map((container) => toContainer(container, next.get(container.id)))
}

/** Without the ones that are gone. */
export const listPlants = (database: Database) => readPlants(database, { endedOn: null })

/** Only the ones that are gone, latest first. */
export const listPastPlants = (database: Database) =>
  readPlants(database, { endedOn: { not: null } }, [{ endedOn: 'desc' }, { createdAt: 'desc' }])

async function readPlants(
  database: Database,
  where: Prisma.PlantWhereInput,
  orderBy: Prisma.PlantOrderByWithRelationInput[] = [{ createdAt: 'asc' }],
): Promise<Plant[]> {
  const [plants, next, season, checks] = await Promise.all([
    database.plant.findMany({ where, orderBy, include: plantInclude }),
    nextCare(database),
    readSeason(database),
    readSoilChecks(database),
  ])
  // Few plants have no pot, so one small query each is fine.
  return Promise.all(
    plants.map(async (plant) => {
      const inPot = plant.placements.some((stay) => !stay.endedOn && stay.containerId)
      const care = inPot ? [] : await lastWateringOf(database, plant.id, plant.placements)
      return toPlant(plant, care, next.get(plant.id), season, checks)
    }),
  )
}

export async function plantDetail(database: Database, id: string): Promise<PlantDetail> {
  const plant = await database.plant.findUnique({ where: { id }, include: plantInclude })
  if (!plant) throw new RequestError(404, "That plant doesn't exist.")
  const [care, next, season, checks, photos] = await Promise.all([
    careOfPlant(database, id, plant.placements),
    nextCare(database),
    readSeason(database),
    readSoilChecks(database),
    database.photo.findMany({ where: { plantId: id }, orderBy: photosNewestFirst }),
  ])
  return toPlantDetail(plant, care, next.get(id), season, checks, photos)
}

export async function containerDetail(database: Database, id: string): Promise<ContainerDetail> {
  const container = await database.container.findUnique({
    where: { id },
    include: containerDetailInclude,
  })
  if (!container) throw new RequestError(404, "That pot doesn't exist.")
  const [care, next] = await Promise.all([containerCare(database, id), nextCare(database)])
  return toContainerDetail(container, care, next.get(id))
}
