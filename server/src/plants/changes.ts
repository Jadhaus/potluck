import type { ContainerInput, ContainerPatch, PlantPatch } from '@potluck/shared'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { checkLocation, checkOwner } from './moves.js'
import { containerDetail, plantDetail } from './views.js'

/** A pot's light is one thing to the app and three columns in the database. */
function toColumns<T extends { light?: ContainerInput['light'] }>({ light, ...rest }: T) {
  if (light === undefined) return rest
  const { window = null, distance = null, growLightHours = null } = light ?? {}
  return { ...rest, window, windowDistance: distance, growLightHours }
}

export async function addContainer(database: Database, input: ContainerInput) {
  await checkLocation(database, input.locationId)
  const { id } = await database.container.create({ data: { id: shortId(), ...toColumns(input) } })
  return containerDetail(database, id)
}

export async function editContainer(database: Database, id: string, patch: ContainerPatch) {
  const before = await containerDetail(database, id)
  await checkLocation(database, patch.locationId)
  const moved = patch.locationId !== undefined && patch.locationId !== (before.location?.id ?? null)
  // The light was the old spot's, so it can't come along unless someone says so.
  const data = toColumns(moved ? { light: null, ...patch } : patch)
  await database.container.update({ where: { id }, data })
  return containerDetail(database, id)
}

export async function editPlant(database: Database, id: string, data: PlantPatch) {
  const { nickname, species } = { ...(await plantDetail(database, id)), ...data }
  if (!nickname && !species) {
    throw new RequestError(400, 'Give the plant a nickname or a species.', 'nickname')
  }
  await checkOwner(database, data.ownerId)
  await database.plant.update({ where: { id }, data })
  return plantDetail(database, id)
}
