import { wateringKinds, type Due, type NextCare, type ScheduleKind } from '@potluck/shared'
import type { Database } from '../lib/database.js'
import { earliest, nextDue } from './due.js'
import { postponements } from './postpone.js'
import { readSeason } from './schedule.js'
import { toDay, toSchedule } from './serialize.js'
import { readSoilChecks } from './soil.js'

type Job = 'water' | 'fertilizer'
/** The latest day each job was done, by pot or plant id. */
type Latest = Map<string, Partial<Record<Job, string>>>

const later = (a: string | undefined, b: string | undefined) => (a && b ? (a > b ? a : b) : (a ?? b))

function collect(rows: { id: string; kind: string; last: string }[]): Latest {
  const latest: Latest = new Map()
  for (const { id, kind, last } of rows) {
    const job = wateringKinds.some((watering) => watering === kind) ? 'water' : 'fertilizer'
    const known = latest.get(id) ?? {}
    latest.set(id, { ...known, [job]: later(known[job], last) })
  }
  return latest
}

const latestOfPots = async (database: Database) =>
  collect(
    await database.$queryRaw`
      SELECT "containerId" AS "id", "kind"::text, max("doneOn")::text AS "last"
      FROM "CareEntry"
      WHERE "containerId" IS NOT NULL AND "kind" IN ('WATER', 'FLUSH', 'FERTILIZE')
      GROUP BY 1, 2`,
  )

/** Follows the same rules as caredFor in care.ts, for every plant at once. */
const latestOfPlants = async (database: Database) =>
  collect(
    await database.$queryRaw`
      SELECT "id", "kind"::text, max("doneOn")::text AS "last"
      FROM (
        SELECT "plantId" AS "id", "kind", "doneOn" FROM "CareEntry" WHERE "plantId" IS NOT NULL
        UNION ALL
        SELECT stay."plantId", care."kind", care."doneOn"
        FROM "Placement" stay
        JOIN "CareEntry" care ON care."containerId" = stay."containerId"
          AND (
            care."doneOn" >= stay."startedOn"
            -- From before it was added: its first home, with no other plant there sooner.
            OR NOT EXISTS (
              SELECT 1 FROM "Placement" sooner
              WHERE (
                sooner."plantId" = stay."plantId"
                AND (sooner."startedOn", sooner."createdAt") < (stay."startedOn", stay."createdAt")
              ) OR (
                sooner."containerId" = stay."containerId"
                AND sooner."plantId" <> stay."plantId"
                AND sooner."startedOn" < stay."startedOn"
              )
            )
          )
          AND (stay."endedOn" IS NULL OR care."doneOn" <= stay."endedOn")
      ) AS "done"
      WHERE "kind" IN ('WATER', 'FLUSH', 'FERTILIZE')
      GROUP BY 1, 2`,
  )

const noDate = (why: 'OUTDOORS' | 'NO_NUMBER' | 'NEVER_DONE' | 'NOT_WANTED'): Due => ({ on: null, why })
const outdoors: NextCare = { water: noDate('OUTDOORS'), fertilizer: noDate('OUTDOORS') }

/**
 * What every pot with a plant in it, and every plant, needs next, by id. A potted plant gets its
 * pot's. Worked out each time and never saved, so correcting the past corrects the dates.
 */
export async function nextCare(database: Database): Promise<Map<string, NextCare>> {
  const [season, plants, ofPots, ofPlants, putOff, checks] = await Promise.all([
    readSeason(database),
    database.plant.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        schedules: true,
        placements: {
          where: { endedOn: null },
          include: { location: true, container: { include: { location: true } } },
        },
      },
    }),
    latestOfPots(database),
    latestOfPlants(database),
    postponements(database),
    readSoilChecks(database),
  ])
  const today = toDay(new Date())

  /** `at` is what the job is done on: the pot, or the plant if it has none. */
  function due(
    plant: (typeof plants)[number],
    kind: ScheduleKind,
    last: string | undefined,
    at: string,
  ): Due {
    const pot = plant.placements[0]?.container
    const found = checks.get(pot?.id ?? '')
    const { schedule, follows, fit } = toSchedule(plant, pot, season, found?.learned ?? 0)
    const numbers = schedule[kind]
    if (follows[kind] === 'OFF') return noDate('NOT_WANTED')
    if (!numbers) return noDate('NO_NUMBER')
    if (!last) return noDate('NEVER_DONE')
    // Doing the job on the same day or later ends the wait.
    // Finding it damp removes the earlier one, so any that's left was chosen after.
    const waits = [putOff.get(at)?.[kind], kind === 'WATER' ? found?.damp : undefined]
    const postponed = waits.find((wait) => wait && wait.on > last) ?? null
    const from = postponed && postponed.until === null ? postponed.on : last
    const next = nextDue(from, numbers, season, today)
    if (next.on === null) return next
    const usual = kind === 'WATER' && fit ? nextDue(from, fit.usual, season, today).on : null
    return { ...next, usual, plantId: plant.id, uncounted: [], postponed }
  }

  const next = new Map<string, NextCare>()
  const inPots = new Map<string, { plantId: string; water: Due; fertilizer: Due }[]>()
  for (const plant of plants) {
    const { id } = plant
    const [stay] = plant.placements
    if (!stay) continue
    const own = ofPlants.get(id)
    const { container } = stay

    // Rain, sun and wind matter more than any number, and Potluck can't see them yet (#34).
    if (stay.kind === 'GROUND' || (container ?? stay).location?.environment === 'OUTDOOR') {
      next.set(id, outdoors)
      if (container) next.set(container.id, outdoors)
    } else if (container) {
      // A plant that just moved in brings its own last watering with it.
      const pot = ofPots.get(container.id)
      const together = inPots.get(container.id) ?? []
      together.push({
        plantId: id,
        water: due(plant, 'WATER', later(own?.water, pot?.water), container.id),
        fertilizer: due(plant, 'FERTILIZE', later(own?.fertilizer, pot?.fertilizer), container.id),
      })
      inPots.set(container.id, together)
    } else {
      // It went into fresh water on its first day there.
      const last = later(own?.water, toDay(stay.startedOn))
      next.set(id, { water: due(plant, 'CHANGE_WATER', last, id), fertilizer: null })
    }
  }

  for (const [potId, together] of inPots) {
    const first = {
      water: earliest(together.map(({ plantId, water }) => ({ plantId, due: water }))),
      fertilizer: earliest(together.map(({ plantId, fertilizer }) => ({ plantId, due: fertilizer }))),
    }
    next.set(potId, first)
    for (const { plantId } of together) next.set(plantId, first)
  }
  return next
}
