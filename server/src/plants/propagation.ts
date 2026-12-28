import {
  isGuideKey,
  type CuttingsInput,
  type Destination,
  type EndingInput,
  type PotUpInput,
  type PropagationMethod,
  type ParentsInput,
  type PropagationPatch,
} from '@potluck/shared'
import type { Plant, Prisma, Propagation } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { saveCare, type By } from './care.js'
import {
  checkLocation,
  checkNotFuture,
  checkOwner,
  checkStageDays,
  lockPlant,
  moveWithin,
  place,
} from './moves.js'
import { fromDay, isWatering } from './serialize.js'

const maxName = 100
const nouns: Partial<Record<PropagationMethod, string>> = { DIVISION: 'division', OFFSET: 'offset' }

/** "Basil cutting", then "Basil cutting 2", carrying on from the ones there already were. */
async function nameCuttings(
  tx: Prisma.TransactionClient,
  { nickname, species, method, count, parentIds }: CuttingsInput,
  parents: Plant[],
): Promise<(string | null)[]> {
  const [parent] = parents
  const from = parents.map((one) => one.nickname ?? one.species ?? 'Plant').join(' × ')
  // Its species is name enough for one that came from somewhere else.
  if (!nickname && !parent && species && count === 1) return [null]
  const ending = ` ${nouns[method] ?? 'cutting'}`
  const base = nickname ?? `${(from || species || '').slice(0, maxName - ending.length - 4)}${ending}`
  const alike = await tx.plant.findMany({
    where: {
      nickname: { startsWith: base },
      ...(parentIds.length > 0 && { parents: { some: { parentId: { in: parentIds } } } }),
    },
    select: { nickname: true },
  })
  const taken = new Set(alike.map((one) => one.nickname))
  const names: string[] = []
  for (let n = 1; names.length < count; n++) {
    const name = n === 1 ? base : `${base} ${n}`
    if (!taken.has(name)) names.push(name)
  }
  return names
}

/** Every plant this one came from, however far back. */
async function ancestorsOf(tx: Prisma.TransactionClient, ids: string[]): Promise<Set<string>> {
  const found = new Set(ids)
  let next = ids
  while (next.length > 0) {
    const rows = await tx.plantParent.findMany({ where: { childId: { in: next } } })
    next = [...new Set(rows.map(({ parentId }) => parentId))].filter((id) => !found.has(id))
    for (const id of next) found.add(id)
  }
  return found
}

async function findParents(tx: Prisma.TransactionClient, ids: string[]) {
  const found = await tx.plant.findMany({ where: { id: { in: ids } } })
  return ids.map((id) => {
    const parent = found.find((one) => one.id === id)
    if (!parent) throw new RequestError(400, "That parent plant doesn't exist.", 'parentId')
    return parent
  })
}

/** Which plants it came from, instead of any it had. */
async function setParents(tx: Prisma.TransactionClient, childId: string, parentIds: string[]) {
  // One change to the family at a time, so two can't make a circle together.
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(39)::text`
  await findParents(tx, parentIds)
  if ((await ancestorsOf(tx, parentIds)).has(childId)) {
    throw new RequestError(409, "A plant can't come from itself or from one grown from it.", 'parentId')
  }
  await tx.plantParent.deleteMany({ where: { childId } })
  await tx.plantParent.createMany({ data: parentIds.map((parentId) => ({ childId, parentId })) })
}

/** Corrects where any plant came from, cutting or not. */
export function changeParents(database: Database, plantId: string, { parentIds }: ParentsInput) {
  return database.$transaction(async (tx) => {
    await lockPlant(tx, plantId)
    await setParents(tx, plantId, parentIds)
  })
}

/** Adds cuttings, each a plant of its own, and what they grow in if that's new. Returns their ids. */
export function addCuttings(database: Database, input: CuttingsInput, source?: By['source']) {
  const { parentIds, method, medium, on, to } = input
  checkNotFuture(on)
  return database.$transaction(async (tx) => {
    const parents = await findParents(tx, parentIds)
    const [parent] = parents
    const names = await nameCuttings(tx, input, parents)
    // Only what both parents share is sure to be true of a cross.
    const shared = <K extends 'species' | 'guide' | 'ownerId'>(key: K) =>
      parent && parents.every((one) => one[key] === parent[key]) ? parent[key] : null
    const species = input.species === undefined ? shared('species') : input.species
    const guide = input.guide === undefined ? shared('guide') : input.guide
    const ownerId = input.ownerId === undefined ? shared('ownerId') : input.ownerId
    if (input.ownerId) await checkOwner(tx, input.ownerId)

    async function newPot(locationId: string | null): Promise<Destination> {
      const { id } = await tx.container.create({
        data: {
          id: shortId(),
          type: medium === 'WATER' ? 'GLASS' : 'POT',
          soilMix: medium === 'MOSS' ? 'MOSS' : null,
          locationId,
        },
      })
      return { kind: 'CONTAINER', containerId: id }
    }
    let shares: Destination | undefined
    if (to.kind === 'NEW') {
      await checkLocation(tx, to.locationId)
      if (to.together) shares = await newPot(to.locationId)
    } else shares = to

    const ids: string[] = []
    for (const nickname of names) {
      const { id } = await tx.plant.create({
        data: {
          id: shortId(),
          nickname,
          species,
          guide: isGuideKey(guide) ? guide : null,
          ownerId,
          propagation: { create: { method, medium, startedOn: fromDay(on) } },
          parents: { create: parentIds.map((parentId) => ({ parentId })) },
        },
      })
      const locationId = to.kind === 'NEW' ? to.locationId : null
      // One alone in water needs no pot of its own.
      const alone = (): Destination | Promise<Destination> =>
        medium === 'WATER' ? { kind: 'WATER', locationId } : newPot(locationId)
      await place(tx, id, shares ?? (await alone()), on, source)
      ids.push(id)
    }
    return ids
  })
}

const dayOrNull = (day: string | null) => (day === null ? null : fromDay(day))

/** Changes how a plant was grown, or starts following one that was already here. */
export function setPropagation(
  database: Database,
  plantId: string,
  { parentIds, startedOn, rootedOn, readyOn, pottedOn, method, medium }: PropagationPatch,
) {
  for (const [field, day] of Object.entries({ startedOn, rootedOn, readyOn, pottedOn })) {
    if (day) checkNotFuture(day, field)
  }
  return database.$transaction(async (tx) => {
    await lockPlant(tx, plantId)
    const before = await tx.propagation.findUnique({ where: { plantId } })
    const data = {
      ...before,
      ...(method && { method }),
      ...(medium && { medium }),
      ...(startedOn && { startedOn: fromDay(startedOn) }),
      ...(rootedOn !== undefined && { rootedOn: dayOrNull(rootedOn) }),
      ...(readyOn !== undefined && { readyOn: dayOrNull(readyOn) }),
      ...(pottedOn !== undefined && { pottedOn: dayOrNull(pottedOn) }),
      plantId,
    }
    if (!data.method || !data.medium || !data.startedOn) {
      throw new RequestError(400, 'Say how it was grown, in what, and when it started.', 'method')
    }
    const row = {
      rootedOn: null,
      readyOn: null,
      pottedOn: null,
      ...data,
      method: data.method,
      medium: data.medium,
      startedOn: data.startedOn,
    }
    checkStageDays(row)
    await tx.propagation.upsert({ where: { plantId }, create: row, update: row })
    if (parentIds) await setParents(tx, plantId, parentIds)
  })
}

/** For a plant that isn't a cutting after all. Its parents stay, because they may still be right. */
export function removePropagation(database: Database, plantId: string) {
  return database.$transaction(async (tx) => {
    await lockPlant(tx, plantId)
    await tx.propagation.deleteMany({ where: { plantId } })
  })
}

/** From here on it's a plant like any other, with its history. */
export function potUp(
  database: Database,
  plantId: string,
  { on, to, watered }: PotUpInput,
  by: By = {},
) {
  checkNotFuture(on)
  return database.$transaction(async (tx) => {
    await lockPlant(tx, plantId)
    const propagation = await tx.propagation.findUnique({ where: { plantId } })
    if (!propagation) throw new RequestError(409, "That plant isn't followed as a cutting.")
    if (propagation.pottedOn) throw new RequestError(409, 'It was already potted up. Reload the page.')
    if (to?.kind === 'WATER') throw new RequestError(400, 'Pick a pot, or the ground.', 'to')
    if (to) await moveWithin(tx, plantId, { to, on }, by.source)
    const stay = await tx.placement.findFirst({ where: { plantId, endedOn: null } })
    if (!stay) throw new RequestError(409, 'That plant is gone. Bring it back first.')
    if (!to && (stay.kind === 'WATER' || propagation.medium === 'WATER')) {
      throw new RequestError(400, 'Pick the pot it goes in.', 'to')
    }
    const potted: Propagation = { ...propagation, pottedOn: fromDay(on) }
    checkStageDays(potted, 'on')
    await tx.propagation.update({ where: { plantId }, data: { pottedOn: potted.pottedOn } })
    // A number for keeping a cutting damp would drown the plant.
    await tx.schedule.deleteMany({ where: { plantId, kind: 'WATER' } })
    if (watered) await waterIn(tx, plantId, stay.containerId, on, by)
  })
}

/** Unless the pot was watered that day already, by whoever potted up the one before it. */
async function waterIn(
  tx: Prisma.TransactionClient,
  plantId: string,
  containerId: string | null,
  on: string,
  by: By,
) {
  const where = containerId ? { containerId } : { plantId }
  if (await tx.careEntry.findFirst({ where: { ...where, ...isWatering, doneOn: fromDay(on) } })) return
  const to = containerId
    ? { kind: 'CONTAINER' as const, containerId }
    : { kind: 'PLANT' as const, plantId }
  await saveCare(tx, { to: [to], kinds: ['WATER'], on }, by)
}

/** It leaves the lists and its pot, and keeps everything else. Also corrects how or when that was. */
export function endPlant(database: Database, plantId: string, { how, on, cause, notes }: EndingInput) {
  if (cause && how !== 'DIED') throw new RequestError(400, 'Only a plant that died has a cause.', 'cause')
  checkNotFuture(on)
  const endedOn = fromDay(on)
  return database.$transaction(async (tx) => {
    await lockPlant(tx, plantId)
    const plant = await tx.plant.findUniqueOrThrow({
      where: { id: plantId },
      include: {
        propagation: true,
        placements: { orderBy: [{ startedOn: 'desc' }, { createdAt: 'desc' }], take: 1 },
      },
    })
    const [stay] = plant.placements
    if (stay && endedOn < stay.startedOn) {
      throw new RequestError(409, "This can't be before the plant's last move.", 'on')
    }
    if (plant.propagation) checkStageDays(plant.propagation, 'on', endedOn)
    if (stay) await tx.placement.update({ where: { id: stay.id }, data: { endedOn } })
    await tx.plant.update({ where: { id: plantId }, data: { ending: how, endedOn, endingCause: cause, endingNotes: notes } })
  })
}

/** Puts it back where it last was, as if it never left. */
export function bringPlantBack(database: Database, plantId: string) {
  return database.$transaction(async (tx) => {
    await lockPlant(tx, plantId)
    const plant = await tx.plant.findUniqueOrThrow({ where: { id: plantId } })
    if (!plant.endedOn) return
    const stay = await tx.placement.findFirst({
      where: { plantId },
      orderBy: [{ startedOn: 'desc' }, { createdAt: 'desc' }],
    })
    if (stay) await tx.placement.update({ where: { id: stay.id }, data: { endedOn: null } })
    await tx.plant.update({
      where: { id: plantId },
      data: { ending: null, endedOn: null, endingCause: null, endingNotes: null },
    })
  })
}
