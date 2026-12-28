import { poleJobs, type ContainerDetail, type ContainerInput, type ContainerPatch, type PlantPatch } from '@potluck/shared'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { mixFor } from './mixes.js'
import { checkLocation, checkNotFuture, checkOwner } from './moves.js'
import { fromDay } from './serialize.js'
import { startOver } from './soil.js'
import { containerDetail, plantDetail } from './views.js'

/** A pot's light is one thing to the app and three columns in the database. */
function toColumns<T extends { light?: ContainerInput['light'] }>({ light, ...rest }: T) {
  if (light === undefined) return rest
  const { window = null, distance = null, growLightHours = null } = light ?? {}
  return { ...rest, window, windowDistance: distance, growLightHours }
}

/** A pot's moss pole, as its own row. Its schedule stays, unless the pole is gone. */
function poleRow(pole: NonNullable<ContainerInput['pole']>) {
  if (pole.addedOn) checkNotFuture(pole.addedOn, 'addedOn')
  return { ...pole, addedOn: pole.addedOn && fromDay(pole.addedOn) }
}

export async function addContainer(database: Database, { pole, ...input }: ContainerInput) {
  await checkLocation(database, input.locationId)
  const { id } = await database.container.create({
    data: {
      id: shortId(),
      ...toColumns(input),
      ...(await mixFor(database, input)),
      ...(pole && { pole: { create: poleRow(pole) } }),
    },
  })
  return containerDetail(database, id)
}

export async function editContainer(database: Database, id: string, { pole, ...patch }: ContainerPatch) {
  const before = await containerDetail(database, id)
  await checkLocation(database, patch.locationId)
  const moved = patch.locationId !== undefined && patch.locationId !== (before.location?.id ?? null)
  // The light was the old spot's, so it can't come along unless someone says so.
  const data = toColumns(moved ? { light: null, ...patch } : patch)
  const row = pole && poleRow(pole)
  await database.$transaction([
    database.container.update({
      where: { id },
      data: { ...data, ...(await mixFor(database, patch)), ...(row && { pole: { upsert: { create: row, update: row } } }) },
    }),
    ...(pole === null
      ? [
          database.mossPole.deleteMany({ where: { containerId: id } }),
          // A new pole must not start out put off.
          database.postponement.deleteMany({ where: { containerId: id, kind: { in: [...poleJobs] } } }),
        ]
      : []),
  ])
  // What was learned was about the pot as it was, and would count what's new twice.
  const after = await containerDetail(database, id)
  const facts = ({ diameterMm, material, soilMix, light, location }: ContainerDetail) =>
    JSON.stringify([diameterMm, material, soilMix, light, location?.id])
  if (facts(after) !== facts(before)) await startOver(database, id)
  return containerDetail(database, id)
}

export async function editPlant(database: Database, id: string, data: PlantPatch) {
  const before = await plantDetail(database, id)
  const { nickname, species } = { ...before, ...data }
  if (!nickname && !species) {
    throw new RequestError(400, 'Give the plant a nickname or a species.', 'nickname')
  }
  await checkOwner(database, data.ownerId)
  await database.plant.update({ where: { id }, data })
  // What was learned was how far off the old guide's days were.
  const potId = before.placement?.container?.id
  if (potId && data.guide !== undefined && data.guide !== before.guide) {
    await startOver(database, potId)
  }
  return plantDetail(database, id)
}
