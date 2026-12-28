import { limitSteps, recheckDays, type SoilCheckInput } from '@potluck/shared'
import type { Prisma } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { saveCare, type By } from './care.js'
import { checkNotFuture } from './moves.js'
import { nextCare } from './next.js'
import { fromDay, toDay } from './serialize.js'

/** What the soil checks of each pot come to, by its id. */
export type SoilChecks = Map<
  string,
  {
    /** Tenths longer to wait, or shorter when it's below 0. */
    learned: number
    /** The latest time it was due and still damp. */
    damp: { id: string; on: string; until: string; damp: true } | undefined
  }
>

const dayMs = 24 * 60 * 60 * 1000
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / dayMs

/**
 * Checks from before fresh soil, or before a plant came or went, don't count any more: the pot
 * dries differently now. Neither do those from before `learnFrom`. They're kept all the same.
 */
export async function readSoilChecks(database: Prisma.TransactionClient): Promise<SoilChecks> {
  const pots = await database.container.findMany({
    where: { soilChecks: { some: {} } },
    select: {
      id: true,
      learnFrom: true,
      soilChecks: { orderBy: { createdAt: 'asc' } },
      care: { where: { kind: 'FRESH_SOIL' }, orderBy: { doneOn: 'desc' }, take: 1 },
      placements: { select: { startedOn: true, endedOn: true } },
    },
  })
  return new Map(
    pots.map(({ id, learnFrom, soilChecks, care, placements }) => {
      const changes = [
        ...care.map(({ doneOn }) => +doneOn),
        ...placements.flatMap(({ startedOn, endedOn }) => [+startedOn, +(endedOn ?? startedOn)]),
      ]
      const changed = Math.max(...changes)
      const counted = soilChecks.filter(
        ({ checkedOn, createdAt }) => +checkedOn > changed && (!learnFrom || createdAt > learnFrom),
      )
      const last = soilChecks.findLast(({ askOn }) => askOn)
      return [
        id,
        {
          learned: limitSteps(counted.reduce((sum, { step }) => sum + step, 0)),
          damp: last?.askOn
            ? { id: last.id, on: toDay(last.checkedOn), until: toDay(last.askOn), damp: true }
            : undefined,
        },
      ]
    }),
  )
}

/**
 * Saves how the soil felt, and the watering that goes with it unless it was still damp. It moves
 * the dates only when it says the wait was wrong: damp once it was due, or bone dry by then. Dry
 * long after says nothing, because someone was just late. See docs/care-guide.md.
 */
export async function checkSoil(
  database: Database,
  containerId: string,
  { soil, on }: SoilCheckInput,
  by?: By,
) {
  checkNotFuture(on)
  if (!(await database.container.findUnique({ where: { id: containerId } }))) {
    throw new RequestError(404, "That pot doesn't exist.")
  }
  const next = (await nextCare(database)).get(containerId)
  if (next && !next.fertilizer) throw new RequestError(409, 'There is no soil in a jar of cuttings.')
  const due = next?.water
  if (!due || due.on === null || due.plantId === null) {
    throw new RequestError(409, "This pot has no watering date, so there's nothing to check against.")
  }
  const { on: dueOn, last, plantId, postponed } = due
  if (on < last) throw new RequestError(400, "This can't be before it was last watered.", 'on')

  const isDue = on >= dueOn
  const skipped = postponed !== null && postponed.until === null
  const dryInTime = on > last && !skipped && daysBetween(dueOn, on) <= 1
  const says = soil === 'DAMP' && isDue ? 1 : soil === 'DRY' && dryInTime ? -1 : 0

  return database.$transaction(async (tx) => {
    // Locked, so a double tap can't count twice.
    await tx.$queryRaw`SELECT 1 FROM "Container" WHERE id = ${containerId} FOR NO KEY UPDATE`
    // One wait counts once, however often it's checked.
    const counted = await tx.soilCheck.count({
      where: { containerId, step: { not: 0 }, careId: null, checkedOn: { gt: fromDay(last) } },
    })
    const plant = await tx.plant.findUniqueOrThrow({
      where: { id: plantId },
      include: { schedules: { where: { kind: 'WATER' } }, propagation: true },
    })
    // Someone's own number stays exactly as it is, and a cutting's isn't about its pot.
    const growing = plant.propagation && !plant.propagation.pottedOn
    const canLearn = counted === 0 && plant.schedules.length === 0 && !growing
    const learned = (await readSoilChecks(tx)).get(containerId)?.learned ?? 0
    const step = canLearn ? limitSteps(learned + says) - learned : 0

    let askOn: string | null = null
    let careId: string | undefined
    if (soil !== 'DAMP') {
      const to = [{ kind: 'CONTAINER' as const, containerId }]
      const [entry] = await saveCare(tx, { to, kinds: ['WATER'], on }, by)
      careId = entry?.id
    } else if (isDue) {
      const wait = recheckDays(daysBetween(last, dueOn))
      askOn = toDay(new Date(Date.parse(on) + wait * dayMs))
      await tx.postponement.deleteMany({ where: { containerId, kind: 'WATER' } })
    }
    const { id } = await tx.soilCheck.create({
      data: {
        id: shortId(),
        containerId,
        checkedOn: fromDay(on),
        soil,
        step,
        askOn: askOn && fromDay(askOn),
        careId,
      },
    })
    return { id, step, askOn }
  })
}

/** Takes back an answer. Fine if it's already gone. One that came with a watering goes with that. */
export const removeSoilCheck = (database: Database, id: string) =>
  database.soilCheck.deleteMany({ where: { id, careId: null } })

/** From now on, only new checks change this pot's dates. */
export async function startOver(database: Database, id: string) {
  const { count } = await database.container.updateMany({
    where: { id },
    data: { learnFrom: new Date() },
  })
  if (count === 0) throw new RequestError(404, "That pot doesn't exist.")
}
