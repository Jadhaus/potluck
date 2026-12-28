import { randomBytes } from 'node:crypto'
import type { SitterInput, Trip, TripInput } from '@potluck/shared'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { lookAhead } from '../plants/next.js'
import { fromDay, toDay } from '../plants/serialize.js'
import { planWatering } from './plan.js'

const today = () => fromDay(toDay(new Date()))
/** It's over the day after they're back. */
const notOver = () => ({ endsOn: { gte: today() } })
/** There's one at a time. */
const findCurrent = (database: Database) =>
  database.trip.findFirst({ where: notOver(), orderBy: { startsOn: 'asc' } })

/** The trip a sitter's link is for, or nothing once it's over or the link is off. */
export const findBySitterKey = (database: Database, sitterKey: string) =>
  database.trip.findFirst({ where: { ...notOver(), sitterKey } })

/** What each pot, or plant with none, needs because of a trip. Worked out each time. */
export async function planTrip(database: Database, trip: { startsOn: Date; endsOn: Date }) {
  const days = { startsOn: toDay(trip.startsOn), endsOn: toDay(trip.endsOn) }
  const { waterings, today } = await lookAhead(database)
  return {
    ...days,
    today,
    waterings: [...waterings].flatMap(([id, watering]) => {
      const plan = planWatering(watering, days, today)
      return plan ? [{ id, due: watering.due, ...plan }] : []
    }),
  }
}

/** `sitterUrl` is where sitters open their link, if this Potluck has an address for them. */
export async function readTrip(database: Database, sitterUrl?: string): Promise<Trip | null> {
  const trip = await findCurrent(database)
  if (!trip) return null
  const { startsOn, endsOn, waterings } = await planTrip(database, trip)
  return {
    id: trip.id,
    startsOn,
    endsOn,
    waterings: waterings.map(({ id, before, away }) => ({ id, before, away })),
    // After the #, so the secret is never sent in an address, where logs would keep it.
    sitter:
      trip.sitterKey && sitterUrl
        ? { link: `${sitterUrl}/sit#${trip.sitterKey}`, notes: trip.sitterNotes }
        : null,
    sitterReady: sitterUrl !== undefined,
  }
}

/** Plans one, or changes the days of the one that's planned. */
export async function setTrip(database: Database, input: TripInput) {
  if (fromDay(input.endsOn) < today()) throw new RequestError(400, 'That day has passed.', 'endsOn')
  const data = { startsOn: fromDay(input.startsOn), endsOn: fromDay(input.endsOn) }
  const trip = await findCurrent(database)
  if (trip) await database.trip.update({ where: { id: trip.id }, data })
  else await database.trip.create({ data: { id: shortId(), ...data } })
}

const gone = () => new RequestError(404, "That trip isn't planned any more. Reload the page.")

export async function removeTrip(database: Database, id: string) {
  const { count } = await database.trip.deleteMany({ where: { id } })
  if (count === 0) throw gone()
}

/** Makes the sitter's link, or changes the notes of the one there is. */
export async function setSitter(database: Database, id: string, { notes }: SitterInput) {
  const { count } = await database.trip.updateMany({ where: { id, ...notOver() }, data: { sitterNotes: notes || null } })
  if (count === 0) throw gone()
  // Only where there's none, so two people at once end up with the same link.
  await database.trip.updateMany({
    where: { id, sitterKey: null },
    data: { sitterKey: randomBytes(32).toString('base64url') },
  })
}

/** Turns the link off for good: the next one is new. */
export async function removeSitter(database: Database, id: string) {
  const { count } = await database.trip.updateMany({ where: { id }, data: { sitterKey: null } })
  if (count === 0) throw gone()
}
