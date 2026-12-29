/**
 * What the air in a room means for its plants, from sensors someone linked to it. See
 * docs/care-guide.md before changing it. Every temperature here is in °C.
 */
import { guide, type GuideKey } from './guide.js'
import { place } from './place.js'

export const readingKinds = ['TEMPERATURE', 'HUMIDITY'] as const
export type ReadingKind = (typeof readingKinds)[number]
export const airLevels = ['LOW', 'HIGH'] as const
export type AirLevel = (typeof airLevels)[number]

/**
 * Where a week's average starts to change the wait, and where it stops. They're apart, so a room
 * near the edge doesn't move dates back and forth. All of them are Potluck's estimates.
 */
export const airLimits = {
  TEMPERATURE: { low: { from: 18, until: 19 }, high: { from: 24, until: 23 } },
  HUMIDITY: { low: { from: 40, until: 43 }, high: { from: 60, until: 57 } },
} as const satisfies Record<ReadingKind, object>

/** Whether a room is unusual for a home. Null when it isn't. */
export function airLevel(kind: ReadingKind, average: number, was: AirLevel | null): AirLevel | null {
  const { low, high } = airLimits[kind]
  if (average < (was === 'LOW' ? low.until : low.from)) return 'LOW'
  if (average > (was === 'HIGH' ? high.until : high.from)) return 'HIGH'
  return null
}

export interface Reading {
  now: number
  /** Over the last week. Null until there are enough readings. */
  average: number | null
  /** The lowest of the last week. */
  low: number | null
  level: AirLevel | null
}
export interface Air {
  temperature: Reading | null
  humidity: Reading | null
}

export const toFahrenheit = (celsius: number) => Math.round((celsius * 9) / 5 + 32)

/** What this plant won't like about its room. Garden plants' cold limits are for the ground. */
export function airProblems(key: GuideKey, { temperature, humidity }: Air): ('COLD' | 'DRY')[] {
  if (guide[key].garden) return []
  const { coldest, humidity: likes } = place[key]
  const cold = temperature?.low != null && toFahrenheit(temperature.low) < coldest.f
  const dry = likes?.level === 'HUMID' && humidity?.level === 'LOW'
  return [cold && ('COLD' as const), dry && ('DRY' as const)].filter((one) => one !== false)
}
