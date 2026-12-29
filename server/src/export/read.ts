import type { Prisma } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'

/**
 * Each person's own settings, the keys their devices are reached with, and what's on the list in
 * Home Assistant or read from it, which is all made again.
 */
type LeftOut = 'Reminder' | 'Device' | 'PushKeys' | 'ListItem' | 'RoomSensor'

/**
 * Every row of every table but those. A new table doesn't compile until it's added here or
 * left out on purpose.
 */
export function readEverything(database: Database) {
  return database.$transaction(
    async (tx) =>
      ({
        Home: await tx.home.findMany(),
        Location: await tx.location.findMany({ orderBy: { createdAt: 'asc' } }),
        Container: await tx.container.findMany({ orderBy: { createdAt: 'asc' } }),
        SoilRecipe: await tx.soilRecipe.findMany({ orderBy: { createdAt: 'asc' } }),
        SoilRecipePart: await tx.soilRecipePart.findMany({ orderBy: [{ recipeId: 'asc' }, { position: 'asc' }] }),
        Supply: await tx.supply.findMany({ orderBy: { createdAt: 'asc' } }),
        MossPole: await tx.mossPole.findMany(),
        PoleSchedule: await tx.poleSchedule.findMany(),
        Plant: await tx.plant.findMany({ orderBy: { createdAt: 'asc' } }),
        PlantParent: await tx.plantParent.findMany(),
        Propagation: await tx.propagation.findMany({ orderBy: { startedOn: 'asc' } }),
        Placement: await tx.placement.findMany({ orderBy: [{ startedOn: 'asc' }, { createdAt: 'asc' }] }),
        Schedule: await tx.schedule.findMany(),
        CareEntry: await tx.careEntry.findMany({ orderBy: [{ doneOn: 'asc' }, { createdAt: 'asc' }] }),
        SoilCheck: await tx.soilCheck.findMany({ orderBy: [{ checkedOn: 'asc' }, { createdAt: 'asc' }] }),
        Postponement: await tx.postponement.findMany(),
        Problem: await tx.problem.findMany({ orderBy: [{ foundOn: 'asc' }, { createdAt: 'asc' }] }),
        Treatment: await tx.treatment.findMany({ orderBy: [{ doneOn: 'asc' }, { createdAt: 'asc' }] }),
        // A sitter's link opens without a sign-in, so its secret stays here.
        Trip: await tx.trip.findMany({ orderBy: { startsOn: 'asc' }, omit: { sitterKey: true } }),
        Photo: await tx.photo.findMany({ orderBy: [{ takenOn: 'asc' }, { createdAt: 'asc' }] }),
        // Only what puts a name to care and plants. Emails are how people sign in.
        Person: await tx.person.findMany({ select: { id: true, name: true }, orderBy: { createdAt: 'asc' } }),
      }) satisfies Record<Exclude<Prisma.ModelName, LeftOut>, object[]>,
    // One moment in time, so nothing points to a row that was added or removed meanwhile.
    { isolationLevel: 'RepeatableRead', timeout: 30_000 },
  )
}

export type Everything = Awaited<ReturnType<typeof readEverything>>
