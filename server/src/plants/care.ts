import { potCare, type CareInput, type CareKind, type CarePatch } from '@potluck/shared'
import type { Placement, Prisma } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { checkNotFuture } from './moves.js'
import { careInclude, careNewestFirst, fromDay } from './serialize.js'

const isPotCare = (kind: CareKind) => (potCare as readonly CareKind[]).includes(kind)

export const containerCare = (database: Database, containerId: string) =>
  database.careEntry.findMany({
    where: { containerId },
    orderBy: careNewestFirst,
    include: careInclude,
  })

/** A plant's own care, and its pots' while it was in them. Both ends of a stay count. */
const caredFor = (plantId: string, stays: Placement[]): Prisma.CareEntryWhereInput => ({
  OR: [
    { plantId },
    ...stays.flatMap(({ containerId, startedOn, endedOn }) =>
      containerId
        ? [{ containerId, doneOn: { gte: startedOn, ...(endedOn && { lte: endedOn }) } }]
        : [],
    ),
  ],
})

export const careOfPlant = (database: Database, plantId: string, stays: Placement[]) =>
  database.careEntry.findMany({
    where: caredFor(plantId, stays),
    orderBy: careNewestFirst,
    include: careInclude,
  })

export const lastWateringOf = (database: Database, plantId: string, stays: Placement[]) =>
  database.careEntry.findMany({
    where: { kind: 'WATER', ...caredFor(plantId, stays) },
    orderBy: careNewestFirst,
    take: 1,
    include: careInclude,
  })

/** Refuses watering one plant that shares, or has, a pot: that belongs on the pot. */
async function checkPotless(tx: Prisma.TransactionClient, plantId: string, on: Date) {
  const stays = await tx.placement.findMany({
    where: { plantId },
    orderBy: [{ startedOn: 'asc' }, { createdAt: 'asc' }],
  })
  const then = stays.filter((stay) => stay.startedOn <= on && (!stay.endedOn || stay.endedOn >= on))
  // Before it was added, the best guess is where it started.
  const places = then.length > 0 ? then : stays.slice(0, 1)
  if (places.every((stay) => stay.containerId)) {
    throw new RequestError(409, 'The plant was in a pot that day. Log this on the pot instead.', 'on')
  }
}

function checkDetails(
  kinds: CareKind[],
  { amountMl, customName }: Pick<CarePatch, 'amountMl' | 'customName'>,
) {
  if (kinds.includes('CUSTOM') !== Boolean(customName)) {
    throw new RequestError(400, 'Say what you did.', 'customName')
  }
  if (amountMl && !kinds.includes('WATER')) {
    throw new RequestError(400, 'Only watering has an amount.', 'amountMl')
  }
}

/** Saves one entry for each kind, and returns them. */
export function logCare(database: Database, input: CareInput) {
  const { to, kinds, on, amountMl, customName, notes } = input
  checkNotFuture(on)
  checkDetails(kinds, input)
  const doneOn = fromDay(on)
  return database.$transaction(async (tx) => {
    if (to.kind === 'CONTAINER') {
      if (!(await tx.container.findUnique({ where: { id: to.containerId } }))) {
        throw new RequestError(404, "That pot doesn't exist.")
      }
      if (!kinds.every((kind) => kind === 'CUSTOM' || isPotCare(kind))) {
        throw new RequestError(400, 'That care is for one plant, not a whole pot.', 'kinds')
      }
    } else {
      if (!(await tx.plant.findUnique({ where: { id: to.plantId } }))) {
        throw new RequestError(404, "That plant doesn't exist.")
      }
      if (kinds.some(isPotCare)) await checkPotless(tx, to.plantId, doneOn)
    }
    const saved = await tx.careEntry.createManyAndReturn({
      data: kinds.map((kind) => ({
        id: shortId(),
        kind,
        containerId: to.kind === 'CONTAINER' ? to.containerId : null,
        plantId: to.kind === 'PLANT' ? to.plantId : null,
        doneOn,
        amountMl: kind === 'WATER' ? amountMl : null,
        customName: kind === 'CUSTOM' ? customName : null,
        notes,
      })),
    })
    return tx.careEntry.findMany({
      where: { id: { in: saved.map(({ id }) => id) } },
      include: careInclude,
    })
  })
}

async function findEntry(tx: Prisma.TransactionClient, id: string) {
  const entry = await tx.careEntry.findUnique({ where: { id } })
  if (!entry) throw new RequestError(404, "That care entry doesn't exist.")
  return entry
}

export function correctCare(database: Database, id: string, { on, ...patch }: CarePatch) {
  if (on) checkNotFuture(on)
  return database.$transaction(async (tx) => {
    const entry = await findEntry(tx, id)
    checkDetails([entry.kind], { ...entry, ...patch })
    // Only a new day: correcting a move may have put it in a pot on the old one.
    const newDay = on && fromDay(on).getTime() !== entry.doneOn.getTime()
    if (newDay && entry.plantId && isPotCare(entry.kind)) {
      await checkPotless(tx, entry.plantId, fromDay(on))
    }
    return tx.careEntry.update({
      where: { id },
      data: { ...patch, ...(on && { doneOn: fromDay(on) }) },
      include: careInclude,
    })
  })
}

export async function removeCare(database: Database, id: string) {
  const { count } = await database.careEntry.deleteMany({ where: { id } })
  if (count === 0) throw new RequestError(404, "That care entry doesn't exist.")
}
