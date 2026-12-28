import {
  poleJobs,
  scheduleKinds,
  type GrowthInput,
  type PoleSchedulePatch,
  type SchedulePatch,
  type Season,
} from '@potluck/shared'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { wakingTime } from './growth.js'
import { checkNotFuture } from './moves.js'
import { fromDay } from './serialize.js'

/** Null until someone says how to tell when it's winter. */
export async function readSeason(database: Database): Promise<Season | null> {
  const home = await database.home.findUnique({ where: { id: 1 } })
  if (!home) return null
  return home.season === 'DAY_LENGTH'
    ? { kind: 'DAY_LENGTH', latitude: home.latitude ?? 0 }
    : { kind: home.season }
}

export async function setSeason(database: Database, season: Season): Promise<Season> {
  const data = {
    season: season.kind,
    latitude: season.kind === 'DAY_LENGTH' ? season.latitude : null,
  }
  await database.home.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data })
  return season
}

export function setSchedule(database: Database, plantId: string, patch: SchedulePatch) {
  return database.$transaction(async (tx) => {
    if (!(await tx.plant.findUnique({ where: { id: plantId } }))) {
      throw new RequestError(404, "That plant doesn't exist.")
    }
    for (const kind of scheduleKinds) {
      const numbers = patch[kind]
      if (numbers === undefined) continue
      if (numbers === null) await tx.schedule.deleteMany({ where: { plantId, kind } })
      else {
        const row =
          numbers === 'OFF' ? { days: null, winterDays: null, pausesInWinter: false } : numbers
        await tx.schedule.upsert({
          where: { plantId_kind: { plantId, kind } },
          create: { plantId, kind, ...row },
          update: row,
        })
      }
    }
  })
}

export function setPoleSchedule(database: Database, poleId: string, patch: PoleSchedulePatch) {
  return database.$transaction(async (tx) => {
    if (!(await tx.mossPole.findUnique({ where: { containerId: poleId } }))) {
      throw new RequestError(404, "That pot doesn't have a moss pole.")
    }
    for (const kind of poleJobs) {
      const days = patch[kind]
      if (days === undefined) continue
      if (days === null) await tx.poleSchedule.deleteMany({ where: { poleId, kind } })
      else {
        const row = { days: days === 'OFF' ? null : days }
        await tx.poleSchedule.upsert({
          where: { poleId_kind: { poleId, kind } },
          create: { poleId, kind, ...row },
          update: row,
        })
      }
    }
  })
}

/** Saves an answer in place of any earlier one. Null goes back to the length of the day. */
export async function setGrowth(
  database: Database,
  plantId: string,
  { on, growing }: GrowthInput,
  season: Season | null,
) {
  checkNotFuture(on)
  if (growing !== null && !wakingTime(on, season)) {
    throw new RequestError(409, "New growth only changes dates around the end of winter, and it isn't then now.")
  }
  const { count } = await database.plant.updateMany({
    where: { id: plantId, endedOn: null },
    data: growing === null ? { growthOn: null, growing: null } : { growthOn: fromDay(on), growing },
  })
  if (count === 0) throw new RequestError(404, "That plant doesn't exist.")
}
