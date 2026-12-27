import { scheduleKinds, type SchedulePatch, type Season } from '@potluck/shared'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'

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
