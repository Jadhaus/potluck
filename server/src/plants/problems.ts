import type { NearbyInput, ProblemEdit, ProblemEnding, ProblemInput } from '@potluck/shared'
import type { Prisma } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { checkNotFuture, lockPlant } from './moves.js'
import { fromDay } from './serialize.js'

interface By {
  personId?: string
}

/** Locks its plant, so two changes to the same problem wait for each other. */
async function findProblem(tx: Prisma.TransactionClient, id: string) {
  const found = await tx.problem.findUnique({ where: { id }, select: { plantId: true } })
  if (!found) throw new RequestError(404, "That problem doesn't exist.")
  await lockPlant(tx, found.plantId)
  const problem = await tx.problem.findUnique({
    where: { id },
    include: { treatments: { orderBy: { doneOn: 'asc' } } },
  })
  if (!problem) throw new RequestError(404, "That problem doesn't exist.")
  return problem
}

const toRow = ({ on, kind, name, notes, treatment, everyDays, times, apart }: ProblemEdit) => ({
  kind,
  name,
  foundOn: fromDay(on),
  notes,
  treatment,
  everyDays,
  times,
  apart,
})

export function addProblem(database: Database, plantId: string, input: ProblemInput, by: By) {
  checkNotFuture(input.on)
  return database.$transaction(async (tx) => {
    await lockPlant(tx, plantId)
    await checkStillHere(tx, plantId)
    const id = shortId()
    await tx.problem.create({ data: { id, plantId, ...toRow(input) } })
    if (input.treated) {
      const doneOn = fromDay(input.on)
      await tx.treatment.create({ data: { id: shortId(), problemId: id, doneOn, doneById: by.personId } })
    }
    return id
  })
}

async function checkStillHere(tx: Prisma.TransactionClient, plantId: string) {
  const { endedOn } = await tx.plant.findUniqueOrThrow({ where: { id: plantId } })
  if (endedOn) throw new RequestError(409, 'That plant is in Past plants.')
}

export function editProblem(database: Database, id: string, input: ProblemEdit) {
  checkNotFuture(input.on)
  return database.$transaction(async (tx) => {
    const { plantId, treatments, endedOn } = await findProblem(tx, id)
    const foundOn = fromDay(input.on)
    const [first] = treatments
    if (first && foundOn > first.doneOn) {
      throw new RequestError(409, "This can't be after the first treatment.", 'on')
    }
    if (endedOn && foundOn > endedOn) throw new RequestError(409, "This can't be after it ended.", 'on')
    await tx.problem.update({ where: { id }, data: toRow(input) })
    return plantId
  })
}

export function removeProblem(database: Database, id: string) {
  return database.$transaction(async (tx) => {
    const { plantId } = await findProblem(tx, id)
    await tx.problem.delete({ where: { id } })
    return plantId
  })
}

export function treat(database: Database, id: string, on: string, by: By) {
  checkNotFuture(on)
  return database.$transaction(async (tx) => {
    const { plantId, foundOn, endedOn } = await findProblem(tx, id)
    const doneOn = fromDay(on)
    if (endedOn) throw new RequestError(409, 'This problem has ended. Bring it back first.')
    if (doneOn < foundOn) throw new RequestError(409, "This can't be before it was found.", 'on')
    await tx.treatment.createMany({
      data: [{ id: shortId(), problemId: id, doneOn, doneById: by.personId }],
      skipDuplicates: true,
    })
    return plantId
  })
}

export function removeTreatment(database: Database, id: string) {
  return database.$transaction(async (tx) => {
    const found = await tx.treatment.findUnique({ where: { id } })
    if (!found) throw new RequestError(404, "That treatment doesn't exist.")
    const { plantId } = await findProblem(tx, found.problemId)
    await tx.treatment.deleteMany({ where: { id } })
    return plantId
  })
}

export function endProblem(database: Database, id: string, { how, on }: ProblemEnding) {
  checkNotFuture(on)
  return database.$transaction(async (tx) => {
    const { plantId, foundOn, treatments } = await findProblem(tx, id)
    const endedOn = fromDay(on)
    const after = treatments.at(-1)?.doneOn ?? foundOn
    if (endedOn < after) throw new RequestError(409, "This can't be before the last treatment.", 'on')
    await tx.problem.update({ where: { id }, data: { outcome: how, endedOn } })
    return plantId
  })
}

/** It's back, or it wasn't gone after all. */
export function reopenProblem(database: Database, id: string) {
  return database.$transaction(async (tx) => {
    const { plantId } = await findProblem(tx, id)
    await tx.problem.update({ where: { id }, data: { outcome: null, endedOn: null } })
    return plantId
  })
}

/** One more treatment than it has had, so there's something to do again. */
export function stillThere(database: Database, id: string) {
  return database.$transaction(async (tx) => {
    const { plantId, treatments, times } = await findProblem(tx, id)
    const more = Math.min(99, Math.max(times, treatments.length + 1))
    await tx.problem.update({ where: { id }, data: { times: more } })
    return plantId
  })
}

/** Remembers that the plants near it were looked at. The ones that have it too get the same treatment. */
export function checkNearby(database: Database, id: string, { on, plantIds }: NearbyInput) {
  checkNotFuture(on)
  return database.$transaction(async (tx) => {
    const found = await findProblem(tx, id)
    const { plantId, kind, name, treatment, everyDays, times, apart } = found
    const day = fromDay(on)
    if (day < found.foundOn) throw new RequestError(409, "This can't be before it was found.", 'on')
    const others = [...new Set(plantIds)].filter((one) => one !== plantId).sort()
    for (const other of others) {
      await lockPlant(tx, other)
      await checkStillHere(tx, other)
      const has = await tx.problem.findFirst({ where: { plantId: other, kind, name, endedOn: null } })
      if (has) continue
      await tx.problem.create({
        data: { id: shortId(), plantId: other, kind, name, treatment, everyDays, times, apart, foundOn: day, nearbyOn: day },
      })
    }
    await tx.problem.update({ where: { id }, data: { nearbyOn: day } })
    return [plantId, ...others]
  })
}
