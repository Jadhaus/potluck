import { askOn } from '@potluck/shared'
import type { Watering } from '../plants/next.js'

const dayMs = 24 * 60 * 60 * 1000
const parse = (day: string) => Date.parse(`${day}T00:00:00Z`)
const plus = (day: string, days: number) => new Date(parse(day) + days * dayMs).toISOString().slice(0, 10)

/** What's due this close to leaving can wait for the last round before the door closes. */
const lastRoundDays = 3

/**
 * What one pot needs for a trip, or null if it can wait until they're back. Everyone waters as
 * usual until the last days, then once more on the way out, and can water again on the day
 * they're back.
 */
export function planWatering(
  { due, after, fineEarly }: Watering,
  { startsOn, endsOn }: { startsOn: string; endsOn: string },
  today: string,
): { before: 'DUE' | 'EARLY' | null; away: string[] } | null {
  /** Each day it needs water from `first`, up to the day they're back. */
  const until = (first: string | null) => {
    const days: string[] = []
    for (let day = first; day && day < endsOn; day = after(day)) days.push(day)
    return days
  }

  let last = due.last
  let next = askOn(due) > today ? askOn(due) : today
  while (next < plus(startsOn, -lastRoundDays)) {
    const then = after(next)
    if (!then) return null
    last = next
    next = then
  }

  const watered = () => until(after(startsOn))
  if (next <= startsOn) return { before: 'DUE', away: watered() }
  const away = until(next)
  if (away.length === 0) return null
  // Half the wait has to be over, or it could still be wet. That's Potluck's estimate.
  const halfway = parse(startsOn) - parse(last) >= (parse(next) - parse(last)) / 2
  if (today <= startsOn && fineEarly && halfway && watered().length < away.length) {
    return { before: 'EARLY', away: watered() }
  }
  return { before: null, away }
}
