import {
  fineEarly,
  poleGuide,
  poleJobs,
  wateringKinds,
  type Due,
  type NextCare,
  type PoleJob,
  type ScheduleKind,
} from '@potluck/shared'
import type { Prisma } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { earliest, nextDue } from './due.js'
import { postponements } from './postpone.js'
import { readSeason } from './schedule.js'
import { isJar, mediumOf, roomInclude, toDay, togetherInclude, toGrowth, toPole, toSchedule } from './serialize.js'
import { readSoilChecks } from './soil.js'

type Job = 'water' | 'fertilizer' | PoleJob
/** The latest day each job was done, by pot or plant id. */
type Latest = Map<string, Partial<Record<Job, string>>>

const later = (a: string | undefined, b: string | undefined) => (a && b ? (a > b ? a : b) : (a ?? b))

function collect(rows: { id: string; kind: string; last: string }[]): Latest {
  const latest: Latest = new Map()
  for (const { id, kind, last } of rows) {
    const job: Job = wateringKinds.some((watering) => watering === kind)
      ? 'water'
      : (poleJobs.find((one) => one === kind) ?? 'fertilizer')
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
      WHERE "containerId" IS NOT NULL
        AND "kind" IN ('WATER', 'FLUSH', 'FERTILIZE', 'WET_POLE', 'TIE_IN', 'EXTEND_POLE')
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
const outdoors: NextCare = { water: noDate('OUTDOORS'), fertilizer: noDate('OUTDOORS'), pole: null }

type PotWithPole = Prisma.ContainerGetPayload<{ include: { pole: { include: { schedules: true } } } }>

/** What it takes to look past the next watering, of a pot or of a plant with none. */
export interface Watering {
  due: Extract<Due, { on: string }>
  /** When it needs water again, if it's watered on that day. Null when there's no telling. */
  after: (on: string) => string | null
  /** Nothing in it minds water a little before its day. */
  fineEarly: boolean
}

/**
 * What every pot with a plant in it, and every plant, needs next, by id. A potted plant gets its
 * pot's. Worked out each time and never saved, so correcting the past corrects the dates.
 */
export const nextCare = async (database: Database): Promise<Map<string, NextCare>> => (await lookAhead(database)).next

/** The same, with what it takes to see further. */
export async function lookAhead(database: Database) {
  const [season, plants, ofPots, ofPlants, putOff, checks] = await Promise.all([
    readSeason(database),
    database.plant.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        schedules: true,
        propagation: true,
        placements: {
          where: { endedOn: null },
          include: {
            location: roomInclude,
            container: {
              include: { location: roomInclude, pole: { include: { schedules: true } }, placements: togetherInclude },
            },
          },
        },
      },
    }),
    latestOfPots(database),
    latestOfPlants(database),
    postponements(database),
    readSoilChecks(database),
  ])
  const today = toDay(new Date())

  /** When a job is next, counted from when it was last done, or skipped since. */
  function count(
    at: string,
    kind: keyof NonNullable<ReturnType<typeof putOff.get>>,
    last: string,
    due: (from: string) => ReturnType<typeof nextDue>,
  ) {
    // Doing the job on the same day or later ends the wait.
    // Finding it damp removes the earlier one, so any that's left was chosen after.
    const waits = [putOff.get(at)?.[kind], kind === 'WATER' ? checks.get(at)?.damp : undefined]
    const postponed = waits.find((wait) => wait && wait.on > last) ?? null
    const from = postponed && postponed.until === null ? postponed.on : last
    return { from, postponed, next: due(from) }
  }

  /** `at` is what the job is done on: the pot, or the plant if it has none. */
  function due(
    plant: (typeof plants)[number],
    kind: ScheduleKind,
    last: string | undefined,
    at: string,
  ): Due {
    const [stay] = plant.placements
    const pot = stay?.container
    const medium = mediumOf(plant.propagation, stay)
    const learned = checks.get(pot?.id ?? '')?.learned ?? 0
    const { schedule, follows, fit } = toSchedule(plant, pot, season, learned, medium)
    const numbers = schedule[kind]
    const growth = toGrowth(plant)
    // A cutting gets no fertilizer yet, which isn't a number anyone is missing.
    if (follows[kind] === 'OFF' || (medium && kind === 'FERTILIZE')) return noDate('NOT_WANTED')
    if (!numbers) return noDate('NO_NUMBER')
    if (!last) return noDate('NEVER_DONE')
    const { from, postponed, next } = count(at, kind, last, (from) =>
      nextDue(from, numbers, season, today, growth),
    )
    if (next.on === null) return next
    const usual = kind === 'WATER' && fit ? nextDue(from, fit.usual, season, today, growth).on : null
    return { ...next, usual, plantId: plant.id, uncounted: [], postponed }
  }

  /** What a pot's moss pole needs, apart from its soil and whatever grows on it. */
  function poleDue(pot: PotWithPole): NextCare['pole'] {
    if (!pot.pole) return null
    const { addedOn, days } = toPole(pot.pole)
    const one = (job: PoleJob): Due => {
      const every = days[job]
      if (every === null) return noDate(pot.pole?.schedules.some(({ kind }) => kind === job) ? 'NOT_WANTED' : 'NO_NUMBER')
      // It goes in wet, with the plant tied to it.
      const last = later(ofPots.get(pot.id)?.[job], addedOn ?? undefined)
      if (!last) return noDate('NEVER_DONE')
      const { pausesInWinter } = poleGuide[job]
      const numbers = { days: every, winterDays: null, pausesInWinter }
      const { postponed, next } = count(pot.id, job, last, (from) =>
        // Not worth a question about winter: without an answer, it never pauses.
        nextDue(from, numbers, season ?? { kind: 'GROWING' }, today),
      )
      if (next.on === null) return next
      return { ...next, usual: null, plantId: null, uncounted: [], postponed }
    }
    return { WET_POLE: one('WET_POLE'), TIE_IN: one('TIE_IN'), EXTEND_POLE: one('EXTEND_POLE') }
  }

  /** For one plant: its next watering from any day, and whether it minds one early. */
  function further(plant: (typeof plants)[number]) {
    const [stay] = plant.placements
    const pot = stay?.container
    const medium = mediumOf(plant.propagation, stay)
    const { schedule } = toSchedule(plant, pot, season, checks.get(pot?.id ?? '')?.learned ?? 0, medium)
    const jar = !stay || isJar(stay) || !pot
    const numbers = schedule[jar ? 'CHANGE_WATER' : 'WATER']
    const growth = toGrowth(plant)
    return {
      after: (on: string) => numbers && nextDue(on, numbers, season, today, growth).on,
      // Without a hole, what the last watering left behind is still down there.
      fineEarly: (due: Watering['due']) =>
        jar || (pot.hasDrainage !== false && (medium !== null || fineEarly(plant.guide, due.winterNow))),
    }
  }
  const waterings = new Map<string, Watering>()
  function look(id: string, due: Due, together: (typeof plants)[number][]) {
    if (due.on === null) return
    const each = together.map(further)
    waterings.set(id, {
      due,
      after: (on) => each.map(({ after }) => after(on)).filter((day) => day !== null).toSorted()[0] ?? null,
      fineEarly: each.every(({ fineEarly }) => fineEarly(due)),
    })
  }

  const next = new Map<string, NextCare>()
  const poles = new Map<string, NextCare['pole']>()
  const inPots = new Map<string, { plantId: string; water: Due; fertilizer: Due | null }[]>()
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
      if (together.length === 0) poles.set(container.id, poleDue(container))
      const jar = isJar(stay)
      // A cutting goes into fresh water or a damp mix on its first day.
      const wet = mediumOf(plant.propagation, stay) ? toDay(stay.startedOn) : undefined
      const watered = later(later(own?.water, pot?.water), wet)
      together.push({
        plantId: id,
        water: due(plant, jar ? 'CHANGE_WATER' : 'WATER', watered, container.id),
        fertilizer: jar ? null : due(plant, 'FERTILIZE', later(own?.fertilizer, pot?.fertilizer), container.id),
      })
      inPots.set(container.id, together)
    } else {
      // It went into fresh water on its first day there.
      const last = later(own?.water, toDay(stay.startedOn))
      const water = due(plant, 'CHANGE_WATER', last, id)
      next.set(id, { water, fertilizer: null, pole: null })
      look(id, water, [plant])
    }
  }

  for (const [potId, together] of inPots) {
    const first = {
      water: earliest(together.map(({ plantId, water }) => ({ plantId, due: water }))),
      // A jar of cuttings has none.
      fertilizer: together.some(({ fertilizer }) => fertilizer)
        ? earliest(together.flatMap(({ plantId, fertilizer }) => (fertilizer ? [{ plantId, due: fertilizer }] : [])))
        : null,
      pole: poles.get(potId) ?? null,
    }
    next.set(potId, first)
    look(potId, first.water, plants.filter(({ id }) => together.some(({ plantId }) => plantId === id)))
    for (const { plantId } of together) next.set(plantId, first)
  }
  return { next, waterings, today }
}
