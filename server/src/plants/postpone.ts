import { poleJobs, type JobKind, type PostponeInput } from '@potluck/shared'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { checkNotFuture } from './moves.js'
import { fromDay, isJar, toDay, togetherInclude } from './serialize.js'

type Postponed = { id: string; on: string; until: string | null; damp: false }

/** The jobs someone put off, by pot or plant id. Some are over, because the job was done since. */
export async function postponements(
  database: Database,
): Promise<Map<string, Partial<Record<JobKind, Postponed>>>> {
  const all = new Map<string, Partial<Record<JobKind, Postponed>>>()
  for (const row of await database.postponement.findMany()) {
    const at = row.containerId ?? row.plantId ?? ''
    const { id, madeOn, until } = row
    all.set(at, { ...all.get(at), [row.kind]: { id, on: toDay(madeOn), until: until && toDay(until), damp: false } })
  }
  return all
}

/** Puts a job off, instead of any earlier time it was put off. */
export async function postpone(database: Database, { to, job, on, until }: PostponeInput) {
  checkNotFuture(on)
  if (until !== null && until <= on) {
    throw new RequestError(400, 'Pick a later day.', 'until')
  }
  const row = { madeOn: fromDay(on), until: until && fromDay(until) }
  return database.$transaction(async (tx) => {
    if (to.kind === 'CONTAINER') {
      const { containerId } = to
      const pot = await tx.container.findUnique({
        where: { id: containerId },
        include: { pole: true, placements: togetherInclude },
      })
      if (!pot) throw new RequestError(404, "That pot doesn't exist.")
      if (!pot.pole && poleJobs.some((one) => one === job)) {
        throw new RequestError(409, 'That pot has no moss pole any more. Reload the page.')
      }
      const jar = isJar({ kind: 'CONTAINER', container: pot })
      if (jar && job !== 'CHANGE_WATER' && !poleJobs.some((one) => one === job)) {
        throw new RequestError(409, 'That jar only has its water changed. Reload the page.')
      }
      if (!jar && job === 'CHANGE_WATER') {
        throw new RequestError(400, 'Only a plant in water has its water changed.', 'job')
      }
      const { id } = await tx.postponement.upsert({
        where: { containerId_kind: { containerId, kind: job } },
        create: { id: shortId(), containerId, kind: job, ...row },
        update: row,
      })
      return { id }
    }
    const { plantId } = to
    if (!(await tx.plant.findUnique({ where: { id: plantId } }))) {
      throw new RequestError(404, "That plant doesn't exist.")
    }
    // A potted plant's jobs belong to its pot, and only a plant in water has dates of its own.
    const inWater = await tx.placement.findFirst({
      where: { plantId, endedOn: null, kind: 'WATER' },
    })
    if (!inWater || job !== 'CHANGE_WATER') {
      throw new RequestError(409, "That plant isn't in water any more. Reload the page.")
    }
    const { id } = await tx.postponement.upsert({
      where: { plantId_kind: { plantId, kind: job } },
      create: { id: shortId(), plantId, kind: job, ...row },
      update: row,
    })
    return { id }
  })
}

/** Asks for a job again right away. Fine if someone already did. */
export const bringBack = (database: Database, id: string) =>
  database.postponement.deleteMany({ where: { id } })
