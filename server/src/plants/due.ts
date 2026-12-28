import type { Due, ScheduleNumbers, Season } from '@potluck/shared'

const dayMs = 24 * 60 * 60 * 1000
const radians = Math.PI / 180
/** Long enough for any number and any winter. */
const longestWait = 4 * 366
/** From here, a day counts as winter for anything that pauses. */
const mostlyWinter = 0.5

const parse = (day: string) => Date.parse(`${day}T00:00:00Z`)
const format = (time: number) => new Date(time).toISOString().slice(0, 10)

/** Hours of daylight, from the usual estimate of the sun's angle. Good to a few minutes. */
export function dayLength(day: string, latitude: number): number {
  const time = parse(day)
  const dayOfYear = (time - Date.UTC(new Date(time).getUTCFullYear(), 0, 0)) / dayMs
  const tilt = -23.44 * Math.cos((2 * Math.PI * (dayOfYear + 10)) / 365)
  const cosine = -Math.tan(latitude * radians) * Math.tan(tilt * radians)
  return (24 / Math.PI) * Math.acos(Math.min(1, Math.max(-1, cosine)))
}

/**
 * How much of a day counts as winter: none with 12 hours of daylight or more, all of it with
 * 10 or less, and a share in between. So plants slow down and wake up gradually.
 */
function winterShare(day: string, season: Season): number {
  if (season.kind !== 'DAY_LENGTH') return season.kind === 'WINTER' ? 1 : 0
  return Math.min(1, Math.max(0, (12 - dayLength(day, season.latitude)) / 2))
}

/**
 * When something is next needed. Every day uses up a share of the wait: a seventh when it's
 * every 7 days, a fourteenth when it's every 14 in winter, and nothing while it's paused.
 */
export function nextDue(
  last: string,
  numbers: ScheduleNumbers,
  season: Season | null,
  today: string,
): Omit<Extract<Due, { on: string }>, 'plantId' | 'usual' | 'uncounted' | 'postponed'> | Extract<Due, { on: null }> {
  const { days, winterDays, pausesInWinter } = numbers
  const winterNow = season !== null && winterShare(today, season) >= mostlyWinter
  if (!pausesInWinter && (winterDays ?? days) === days) {
    const on = format(parse(last) + days * dayMs)
    return { on, last, numbers, season: 'ALL_YEAR', paused: false, winterNow }
  }
  if (!season) return { on: null, why: 'NO_SEASON' }

  const perWinterDay = pausesInWinter ? 0 : 1 / (winterDays ?? days)
  const restsOn = (time: number) =>
    pausesInWinter && winterShare(format(time), season) >= mostlyWinter
  const end = parse(last) + longestWait * dayMs

  let time = parse(last)
  let used = 0
  let winter = 0
  let waited = 0
  while (used < 1 - 1e-9 && time < end) {
    time += dayMs
    const share = winterShare(format(time), season)
    used += (1 - share) / days + share * perWinterDay
    winter += share
    waited++
  }

  // Anything that pauses waits until winter is over, even if it was already due.
  const paused = restsOn(parse(today))
  if (paused) time = Math.max(time, parse(today))
  while (restsOn(time) && time < end) time += dayMs
  if (time >= end) return { on: null, why: 'PAUSED' }

  return {
    on: format(time),
    last,
    numbers,
    season: winter === 0 ? 'GROWING' : winter === waited ? 'WINTER' : 'BETWEEN',
    paused,
    winterNow,
  }
}

const reasons = ['OUTDOORS', 'NO_SEASON', 'NEVER_DONE', 'PAUSED', 'NO_NUMBER', 'NOT_WANTED'] as const

/** What a pot needs first. With no dates at all, the most useful reason why. */
export function earliest(plants: { plantId: string; due: Due }[]): Due {
  const dues = plants.map(({ due }) => due)
  let first: Extract<Due, { on: string }> | undefined
  for (const due of dues) {
    if (due.on !== null && (!first || due.on < first.on)) first = due
  }
  if (first) {
    const uncounted = plants
      .filter(({ due }) => due.on === null && due.why !== 'NOT_WANTED')
      .map(({ plantId }) => plantId)
    return { ...first, uncounted }
  }
  const why = reasons.find((reason) => dues.some((due) => due.on === null && due.why === reason))
  return { on: null, why: why ?? 'NO_NUMBER' }
}
