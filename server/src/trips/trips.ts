import type { Trip, TripInput } from '@potluck/shared'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { lookAhead } from '../plants/next.js'
import { fromDay, toDay } from '../plants/serialize.js'
import { planWatering } from './plan.js'

const today = () => fromDay(toDay(new Date()))
/** There's one at a time, and it's over the day after they're back. */
const findCurrent = (database: Database) =>
  database.trip.findFirst({ where: { endsOn: { gte: today() } }, orderBy: { startsOn: 'asc' } })

export async function readTrip(database: Database): Promise<Trip | null> {
  const trip = await findCurrent(database)
  if (!trip) return null
  const days = { startsOn: toDay(trip.startsOn), endsOn: toDay(trip.endsOn) }
  const { waterings, today } = await lookAhead(database)
  return {
    id: trip.id,
    ...days,
    waterings: [...waterings].flatMap(([id, watering]) => {
      const plan = planWatering(watering, days, today)
      return plan ? [{ id, ...plan }] : []
    }),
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

export async function removeTrip(database: Database, id: string) {
  const { count } = await database.trip.deleteMany({ where: { id } })
  if (count === 0) throw new RequestError(404, "That trip isn't planned any more. Reload the page.")
}
