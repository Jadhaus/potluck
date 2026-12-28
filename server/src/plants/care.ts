import { poleJobs, potCare, wateringKinds, type Already, type CareInput, type CareKind, type CarePatch, type PlantCareInput } from '@potluck/shared'
import type { CareSource, Placement, Plant, Prisma } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { AlreadyDone, RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { checkNotFuture } from './moves.js'
import { careInclude, careNewestFirst, fromDay, isWatering, toCareEntry } from './serialize.js'

const isPotCare = (kind: CareKind) => (potCare as readonly CareKind[]).includes(kind)
const isPoleCare = (kind: CareKind) => (poleJobs as readonly CareKind[]).includes(kind)

export const containerCare = (database: Database, containerId: string) =>
  database.careEntry.findMany({
    where: { containerId },
    orderBy: careNewestFirst,
    include: careInclude,
  })

/**
 * A pot's care from before a plant's first day in it. It's the plant's too if that pot was its first
 * home and no other plant was there sooner: it's how the day a new plant was last watered is saved.
 */
function beforeItWasAdded(plantId: string, stays: Placement[]): Prisma.CareEntryWhereInput[] {
  const [first] = stays.toSorted(
    (a, b) => +a.startedOn - +b.startedOn || +a.createdAt - +b.createdAt,
  )
  if (!first?.containerId) return []
  const { containerId, startedOn } = first
  const sooner = { plantId: { not: plantId }, startedOn: { lt: startedOn } }
  return [
    { containerId, doneOn: { lt: startedOn }, container: { placements: { none: sooner } } },
  ]
}

/**
 * A plant's own care, and its pots' while it was in them. Both ends of a stay count.
 * latestOfPlants follows the same rules, so change both together.
 */
const caredFor = (plantId: string, stays: Placement[]): Prisma.CareEntryWhereInput => ({
  OR: [
    { plantId },
    ...beforeItWasAdded(plantId, stays),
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
    where: { ...isWatering, ...caredFor(plantId, stays) },
    orderBy: careNewestFirst,
    take: 1,
    include: careInclude,
  })

/** Refuses watering one plant that shares, or has, a pot: that belongs on the pot. */
async function checkPotless(tx: Prisma.TransactionClient, plant: Plant, on: Date) {
  const stays = await tx.placement.findMany({
    where: { plantId: plant.id },
    orderBy: [{ startedOn: 'asc' }, { createdAt: 'asc' }],
  })
  const then = stays.filter((stay) => stay.startedOn <= on && (!stay.endedOn || stay.endedOn >= on))
  // Before it was added, the best guess is where it started.
  const places = then.length > 0 ? then : stays.slice(0, 1)
  if (places.every((stay) => stay.containerId)) {
    // Named, because it may be one of a whole room.
    const name = plant.nickname ?? plant.species ?? 'That plant'
    throw new RequestError(409, `${name} was in a pot that day. Log this on the pot instead.`, 'on')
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

/** The ids of the pots and plants watered on a day. */
export async function wateredOn(database: Database, on: string): Promise<string[]> {
  const entries = await database.careEntry.findMany({
    where: { ...isWatering, doneOn: fromDay(on) },
    select: { containerId: true, plantId: true },
  })
  return [...new Set(entries.flatMap((entry) => entry.containerId ?? entry.plantId ?? []))]
}

/** Finds what was cared for, and refuses care that doesn't belong on it. */
async function checkTarget(
  tx: Prisma.TransactionClient,
  to: CareInput['to'][number],
  kinds: CareKind[],
  doneOn: Date,
) {
  if (to.kind === 'CONTAINER') {
    const pot = await tx.container.findUnique({ where: { id: to.containerId }, include: { pole: true } })
    if (!pot) throw new RequestError(404, "That pot doesn't exist.")
    if (!pot.pole && kinds.some(isPoleCare)) {
      throw new RequestError(409, 'That pot has no moss pole any more. Reload the page.', 'kinds')
    }
    if (!kinds.every((kind) => kind === 'CUSTOM' || isPotCare(kind) || isPoleCare(kind))) {
      throw new RequestError(400, 'That care is for one plant, not a whole pot.', 'kinds')
    }
    return { containerId: to.containerId }
  }
  const plant = await tx.plant.findUnique({ where: { id: to.plantId } })
  if (!plant) throw new RequestError(404, "That plant doesn't exist.")
  if (kinds.some(isPoleCare)) throw new RequestError(400, 'A moss pole belongs to a pot.', 'kinds')
  if (kinds.some(isPotCare)) await checkPotless(tx, plant, doneOn)
  return { plantId: plant.id }
}

/**
 * The pot a plant was in on a day, or nothing if it had none. On the day it moved, that's the new
 * one. Before it was added, the best guess is where it started.
 */
async function potOn(tx: Prisma.TransactionClient, plantId: string, on: Date) {
  const stays = await tx.placement.findMany({
    where: { plantId },
    orderBy: [{ startedOn: 'asc' }, { createdAt: 'asc' }],
  })
  const stay = stays.findLast(
    ({ startedOn, endedOn }) => startedOn <= on && (!endedOn || endedOn >= on),
  )
  return (stay ?? stays[0])?.containerId ?? undefined
}

/** What to log on what. Care ticked in a plant's form can be for the plant, its pot or both. */
async function targetsOf(
  tx: Prisma.TransactionClient,
  input: CareInput | PlantCareInput,
  doneOn: Date,
): Promise<{ to: CareInput['to'][number]; kinds: CareKind[] }[]> {
  const { to, kinds } = input
  const containerId = 'withPot' in input && (await potOn(tx, input.to[0].plantId, doneOn))
  if (!containerId) return to.map((one) => ({ to: one, kinds }))
  const forPot = kinds.filter((kind) => isPotCare(kind) || isPoleCare(kind))
  const forPlant = kinds.filter((kind) => !forPot.includes(kind))
  return [
    { to: { kind: 'CONTAINER' as const, containerId }, kinds: forPot },
    ...to.map((one) => ({ to: one, kinds: forPlant })),
  ].filter(({ kinds }) => kinds.length > 0)
}

/** Doing these twice in a day can harm a plant, so a second time has to be meant. */
const onceADay: Partial<Record<CareKind, readonly CareKind[]>> = {
  WATER: wateringKinds,
  FERTILIZE: ['FERTILIZE'],
}

/** Refuses care that was already done that day, unless the person has seen that entry. */
async function checkNotDone(
  tx: Prisma.TransactionClient,
  rows: Prisma.CareEntryCreateManyInput[],
  doneOn: Date,
  seen: string[] = [],
) {
  const once = rows.filter(({ kind }) => onceADay[kind])
  if (once.length === 0) return
  const checked = once.flatMap(({ kind }) => onceADay[kind] ?? [])
  const pots = [...new Set(once.flatMap(({ containerId }) => containerId ?? []))]
  const plants = [...new Set(once.flatMap(({ plantId }) => plantId ?? []))]
  // Locked, so when two people save at once, the second one sees the first. In order, so they
  // can't each wait for the other.
  await tx.$queryRaw`SELECT 1 FROM "Container" WHERE id = ANY(${pots}) ORDER BY id FOR NO KEY UPDATE`
  await tx.$queryRaw`SELECT 1 FROM "Plant" WHERE id = ANY(${plants}) ORDER BY id FOR NO KEY UPDATE`
  const entries = await tx.careEntry.findMany({
    where: {
      doneOn,
      kind: { in: checked },
      OR: [{ containerId: { in: pots } }, { plantId: { in: plants } }],
    },
    orderBy: { createdAt: 'desc' },
    include: careInclude,
  })
  const already = once.flatMap(({ containerId, plantId, kind }): Already => {
    const id = containerId ?? plantId
    const latest = entries.find(
      (entry) =>
        (entry.containerId ?? entry.plantId) === id && onceADay[kind]?.includes(entry.kind),
    )
    return id && latest && !seen.includes(latest.id) ? [{ to: id, entry: toCareEntry(latest) }] : []
  })
  if (already.length > 0) throw new AlreadyDone(already)
}

/** Who did it, and how it was logged. */
export interface By {
  personId?: string
  source?: CareSource
}

/** Saves one entry for each kind on each target, and returns them. Saves all or nothing. */
export const logCare = (database: Database, input: CareInput | PlantCareInput, by?: By) =>
  database.$transaction((tx) => saveCare(tx, input, by))

/** The same, as part of something bigger. */
export async function saveCare(
  tx: Prisma.TransactionClient,
  input: CareInput | PlantCareInput,
  { personId, source }: By = {},
) {
  const { on, amountMl, customName, notes, seen } = input
  checkNotFuture(on)
  checkDetails(input.kinds, input)
  const doneOn = fromDay(on)
  const data: Prisma.CareEntryCreateManyInput[] = []
  for (const { to, kinds } of await targetsOf(tx, input, doneOn)) {
    const target = await checkTarget(tx, to, kinds, doneOn)
    for (const kind of kinds) {
      data.push({
        id: shortId(),
        kind,
        ...target,
        doneOn,
        amountMl: kind === 'WATER' ? amountMl : null,
        customName: kind === 'CUSTOM' ? customName : null,
        notes,
        doneById: personId,
        source,
      })
    }
  }
  await checkNotDone(tx, data, doneOn, seen)
  await tx.careEntry.createMany({ data })
  return tx.careEntry.findMany({
    where: { id: { in: data.map(({ id }) => id) } },
    include: careInclude,
  })
}

async function findEntry(tx: Prisma.TransactionClient, id: string) {
  const entry = await tx.careEntry.findUnique({ where: { id }, include: { plant: true } })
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
    if (newDay && entry.plant && isPotCare(entry.kind)) {
      await checkPotless(tx, entry.plant, fromDay(on))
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

/** Takes back care someone logged through Claude. Claude can't remove any other. */
export async function undoClaudesCare(database: Database, id: string, personId: string) {
  const { count } = await database.careEntry.deleteMany({
    where: { id, source: 'ASSISTANT', doneById: personId },
  })
  if (count === 0) {
    throw new RequestError(404, "That isn't care you logged through Claude. Correct it in Potluck instead.")
  }
}
