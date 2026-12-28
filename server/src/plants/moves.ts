import type { Destination, MoveInput, PlantInput } from '@potluck/shared'
import type { CareSource, Placement, Prisma, Propagation } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { fromDay } from './serialize.js'

const dayMs = 24 * 60 * 60 * 1000

export function checkNotFuture(day: string, field = 'on') {
  // The person can be a day ahead of UTC, so allow one day.
  if (fromDay(day).getTime() > Date.now() + dayMs) {
    throw new RequestError(400, "The date can't be in the future.", field)
  }
}

export async function checkLocation(tx: Prisma.TransactionClient, id: string | null | undefined) {
  if (id && !(await tx.location.findUnique({ where: { id } }))) {
    throw new RequestError(400, "That location doesn't exist.", 'locationId')
  }
}

export async function checkOwner(tx: Prisma.TransactionClient, id: string | null | undefined) {
  if (id && !(await tx.person.findFirst({ where: { id, removedAt: null } }))) {
    throw new RequestError(400, "That person isn't on the list.", 'ownerId')
  }
}

/** The columns for a place, once it's known to exist. */
async function checkPlace(tx: Prisma.TransactionClient, to: Destination) {
  const containerId = to.kind === 'CONTAINER' ? to.containerId : null
  const locationId = to.kind === 'CONTAINER' ? null : to.locationId
  if (containerId && !(await tx.container.findUnique({ where: { id: containerId } }))) {
    throw new RequestError(400, "That pot doesn't exist.", 'to')
  }
  await checkLocation(tx, locationId)
  return { kind: to.kind, containerId, locationId }
}

export async function place(
  tx: Prisma.TransactionClient,
  plantId: string,
  to: Destination,
  on: string,
  source?: CareSource,
) {
  const where = await checkPlace(tx, to)
  await tx.placement.create({
    data: { id: shortId(), plantId, ...where, startedOn: fromDay(on), source },
  })
}

type StageDays = Pick<Propagation, 'startedOn' | 'rootedOn' | 'readyOn' | 'pottedOn'>
const stages = [
  { field: 'startedOn', problem: "This can't be before it was started." },
  { field: 'rootedOn', problem: "This can't be before its roots were showing." },
  { field: 'readyOn', problem: "This can't be before it was ready to pot up." },
  { field: 'pottedOn', problem: "This can't be before it was potted up." },
] as const

/**
 * Refuses a stage from before an earlier one, and `end` from before any. `field` is what the form
 * calls the day, when it asks for only one.
 */
export function checkStageDays(days: StageDays, field?: string, end?: Date) {
  let latest: { day: Date; problem: string } | undefined
  const all = [...stages, { field: 'on' as const, problem: '' }]
  for (const stage of all) {
    const day = stage.field === 'on' ? end : days[stage.field]
    if (!day) continue
    if (latest && day < latest.day) {
      throw new RequestError(409, latest.problem, field ?? stage.field)
    }
    latest = { day, problem: stage.problem }
  }
}

type Place = Pick<Placement, 'kind' | 'containerId' | 'locationId'>
const samePlace = (a: Place | undefined, b: Place | undefined) =>
  a !== undefined &&
  b !== undefined &&
  a.kind === b.kind &&
  a.containerId === b.containerId &&
  a.locationId === b.locationId

/** Locks the plant, so two changes to its history happen one after the other. */
export async function lockPlant(tx: Prisma.TransactionClient, id: string) {
  const found = await tx.$queryRaw<unknown[]>`SELECT 1 FROM "Plant" WHERE id = ${id} FOR UPDATE`
  if (found.length === 0) throw new RequestError(404, "That plant doesn't exist.")
}

/** One stay in a plant's history, with the ones before and after it. */
async function findStay(tx: Prisma.TransactionClient, plantId: string, id: string) {
  await lockPlant(tx, plantId)
  const history = await tx.placement.findMany({
    where: { plantId },
    orderBy: [{ startedOn: 'asc' }, { createdAt: 'asc' }],
  })
  const index = history.findIndex((stay) => stay.id === id)
  const stay = history[index]
  if (!stay) throw new RequestError(404, "That move doesn't exist.")
  return { before: history[index - 1], stay, after: history[index + 1] }
}

/** Adds a plant and records where it starts. Returns its id. */
export function addPlant(database: Database, { to, on, ...about }: PlantInput, source?: CareSource) {
  checkNotFuture(on)
  return database.$transaction(async (tx) => {
    await checkOwner(tx, about.ownerId)
    const plant = await tx.plant.create({ data: { id: shortId(), ...about } })
    await place(tx, plant.id, to, on, source)
    return plant.id
  })
}

/** Ends the plant's current stay and starts the next one, on the same day. */
export function movePlant(
  database: Database,
  plantId: string,
  move: MoveInput,
  source?: CareSource,
) {
  checkNotFuture(move.on)
  return database.$transaction(async (tx) => {
    await lockPlant(tx, plantId)
    await moveWithin(tx, plantId, move, source)
    await potUpOutOfWater(tx, plantId, move)
  })
}

/** A cutting in water that goes into a pot or the ground was potted up, whoever says it moved. */
async function potUpOutOfWater(tx: Prisma.TransactionClient, plantId: string, { to, on }: MoveInput) {
  const propagation = await tx.propagation.findUnique({ where: { plantId } })
  if (!propagation || propagation.pottedOn || propagation.medium !== 'WATER' || to.kind === 'WATER') return
  const pot =
    to.kind === 'CONTAINER' && (await tx.container.findUnique({ where: { id: to.containerId } }))
  if (pot && pot.type === 'GLASS') return
  const pottedOn = fromDay(on)
  checkStageDays({ ...propagation, pottedOn }, 'on')
  await tx.propagation.update({ where: { plantId }, data: { pottedOn } })
}

/** The move itself, as part of something bigger. The plant is locked. */
export async function moveWithin(
  tx: Prisma.TransactionClient,
  plantId: string,
  { to, on }: MoveInput,
  source?: CareSource,
) {
  const plant = await tx.plant.findUniqueOrThrow({ where: { id: plantId } })
  if (plant.endedOn) throw new RequestError(409, 'That plant is gone. Bring it back first.')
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
  await place(tx, plantId, to, on, source)
}

/** Corrects where and when one stay started. The stay before it ends on the new day. */
export function correctStay(
  database: Database,
  plantId: string,
  id: string,
  { to, on }: MoveInput,
) {
  checkNotFuture(on)
  const startedOn = fromDay(on)
  return database.$transaction(async (tx) => {
    const { before, stay, after } = await findStay(tx, plantId, id)
    const where = await checkPlace(tx, to)
    if (samePlace(before, where) || samePlace(after, where)) {
      throw new RequestError(
        409,
        'The plant was already there just before or after. Remove this move instead.',
        'to',
      )
    }
    if (before && startedOn < before.startedOn) {
      throw new RequestError(409, "This can't be before the move that came earlier.", 'on')
    }
    if (stay.endedOn && startedOn > stay.endedOn) {
      throw new RequestError(409, "This can't be after the plant's next move.", 'on')
    }
    if (before) await tx.placement.update({ where: { id: before.id }, data: { endedOn: startedOn } })
    await tx.placement.update({ where: { id }, data: { ...where, startedOn } })
    // The move was its potting up, so that was on the new day too.
    const propagation = await tx.propagation.findUnique({ where: { plantId } })
    if (before && propagation?.pottedOn && +propagation.pottedOn === +stay.startedOn) {
      checkStageDays({ ...propagation, pottedOn: startedOn }, 'on')
      await tx.propagation.update({ where: { plantId }, data: { pottedOn: startedOn } })
    }
  })
}

/** Removes a stay that never happened. The one before it covers its days. */
export function removeStay(database: Database, plantId: string, id: string) {
  return database.$transaction(async (tx) => {
    const { before, stay, after } = await findStay(tx, plantId, id)
    if (!before && !after) {
      throw new RequestError(409, 'This is the only place the plant has been. Correct it instead.')
    }
    // Taking out the middle of A, B, A leaves one stay in A.
    const rejoined = after && samePlace(before, after) ? after : undefined
    await tx.placement.deleteMany({ where: { id: { in: [id, ...(rejoined ? [rejoined.id] : [])] } } })
    // Last, because a plant can only have one stay without an end.
    if (before) {
      await tx.placement.update({
        where: { id: before.id },
        data: { endedOn: (rejoined ?? stay).endedOn },
      })
      // It never left what it was growing in, so it wasn't potted up either.
      await tx.propagation.updateMany({
        where: { plantId, pottedOn: stay.startedOn },
        data: { pottedOn: null },
      })
    }
  })
}

/** Deletes a plant that was added by mistake, its history and its own care. Pot care stays. */
/** Gives back the ids of its photos, whose files are still there. */
export function removePlant(database: Database, id: string) {
  return database.$transaction(async (tx) => {
    await lockPlant(tx, id)
    if (await tx.plantParent.findFirst({ where: { parentId: id } })) {
      throw new RequestError(409, "Other plants were grown from this one, so it can't be removed. If it's gone, say what happened to it instead.")
    }
    const photos = await tx.photo.findMany({ where: { plantId: id }, select: { id: true } })
    await tx.careEntry.deleteMany({ where: { plantId: id } })
    await tx.placement.deleteMany({ where: { plantId: id } })
    await tx.plant.delete({ where: { id } })
    return photos.map((photo) => photo.id)
  })
}

/** Deletes a pot no plant has lived in. Any other is part of a plant's history. */
export function removeContainer(database: Database, id: string) {
  return database.$transaction(async (tx) => {
    // Locked, so a plant can't move in meanwhile.
    const found = await tx.$queryRaw<unknown[]>`
      SELECT 1 FROM "Container" WHERE id = ${id} FOR UPDATE`
    if (found.length === 0) throw new RequestError(404, "That pot doesn't exist.")
    if (await tx.placement.findFirst({ where: { containerId: id } })) {
      throw new RequestError(
        409,
        "Plants have lived in this pot, so it can't be removed. Correct their history first.",
      )
    }
    await tx.careEntry.deleteMany({ where: { containerId: id } })
    await tx.container.delete({ where: { id } })
  })
}
