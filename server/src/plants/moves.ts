import type { Destination, MoveInput, PlantInput } from '@potluck/shared'
import type { Prisma } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { fromDay } from './serialize.js'

const dayMs = 24 * 60 * 60 * 1000

function checkNotFuture(day: string) {
  // The person can be a day ahead of UTC, so allow one day.
  if (fromDay(day).getTime() > Date.now() + dayMs) {
    throw new RequestError(400, "The date can't be in the future.", 'on')
  }
}

export async function checkLocation(tx: Prisma.TransactionClient, id: string | null | undefined) {
  if (id && !(await tx.location.findUnique({ where: { id } }))) {
    throw new RequestError(400, "That location doesn't exist.", 'locationId')
  }
}

async function place(tx: Prisma.TransactionClient, plantId: string, to: Destination, on: string) {
  const containerId = to.kind === 'CONTAINER' ? to.containerId : null
  const locationId = to.kind === 'CONTAINER' ? null : to.locationId
  if (containerId && !(await tx.container.findUnique({ where: { id: containerId } }))) {
    throw new RequestError(400, "That pot doesn't exist.", 'to')
  }
  await checkLocation(tx, locationId)
  await tx.placement.create({
    data: { id: shortId(), plantId, kind: to.kind, containerId, locationId, startedOn: fromDay(on) },
  })
}

/** Adds a plant and records where it starts. Returns its id. */
export function addPlant(database: Database, { nickname, species, to, on }: PlantInput) {
  checkNotFuture(on)
  return database.$transaction(async (tx) => {
    const plant = await tx.plant.create({ data: { id: shortId(), nickname, species } })
    await place(tx, plant.id, to, on)
    return plant.id
  })
}

/** Ends the plant's current stay and starts the next one, on the same day. */
export function movePlant(database: Database, plantId: string, { to, on }: MoveInput) {
  checkNotFuture(on)
  return database.$transaction(async (tx) => {
    // Locks the plant, so two moves at once happen one after the other.
    const found = await tx.$queryRaw<unknown[]>`
      SELECT 1 FROM "Plant" WHERE id = ${plantId} FOR UPDATE`
    if (found.length === 0) throw new RequestError(404, "That plant doesn't exist.")

    const current = await tx.placement.findFirst({ where: { plantId, endedOn: null } })
    if (current) {
      const same =
        current.kind === to.kind &&
        (to.kind === 'CONTAINER'
          ? current.containerId === to.containerId
          : current.locationId === to.locationId)
      if (same) throw new RequestError(409, 'The plant is already there.', 'to')
      if (fromDay(on) < current.startedOn) {
        throw new RequestError(409, "The move can't be before the plant's last move.", 'on')
      }
      await tx.placement.update({ where: { id: current.id }, data: { endedOn: fromDay(on) } })
    }
    await place(tx, plantId, to, on)
  })
}
