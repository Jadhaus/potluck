import type { ScheduleNumbers, Season } from '@potluck/shared'
import { dayLength, notYetDays, type Growth } from './due.js'

const dayMs = 24 * 60 * 60 * 1000
/** Still worth asking this long after the days say winter is over, for a plant that wakes late. */
const lateDays = 28

const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * dayMs).toISOString().slice(0, 10)

/**
 * The part of the year when a plant can wake up, while the days get longer: from the shortest one
 * to a while after winter is over. `askFrom` is when the days start to say it could be soon.
 * Null at any other time.
 */
export function wakingTime(day: string, season: Season | null) {
  if (season?.kind !== 'DAY_LENGTH' || season.latitude === 0) return null
  const { latitude } = season
  const year = Number(day.slice(0, 4))
  const shortest = [year - 1, year].map((one) => `${one}-${latitude > 0 ? '12' : '06'}-21`)
  const from = shortest.findLast((one) => one <= day)!
  let askFrom = from
  while (dayLength(askFrom, latitude) <= 10) askFrom = addDays(askFrom, 1)
  let over = askFrom
  while (dayLength(over, latitude) < 12) over = addDays(over, 1)
  const until = addDays(over, lateDays)
  return day <= until ? { from, askFrom, until } : null
}

const winterMatters = (numbers: ScheduleNumbers | null | undefined) =>
  !!numbers && (numbers.pausesInWinter || (numbers.winterDays ?? numbers.days) !== numbers.days)

/** Whether to ask about new growth, and this year's answer. Null when it would change nothing. */
export function growthNow(
  growth: Growth | null,
  numbers: (ScheduleNumbers | null | undefined)[],
  season: Season | null,
  today: string,
) {
  const waking = wakingTime(today, season)
  if (!waking || !numbers.some(winterMatters)) return null
  const answer = growth && growth.on >= waking.from ? growth : null
  const askAgain = answer && !answer.growing ? addDays(answer.on, notYetDays) : null
  return {
    answer: answer && { ...answer, askAgain },
    ask: today >= waking.askFrom && (!answer || (askAgain !== null && askAgain <= today)),
  }
}
