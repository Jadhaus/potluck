import { expect, it } from 'vitest'
import type { Watering } from '../plants/next.js'
import { planWatering } from './plan.js'

const plus = (day: string, days: number) =>
  new Date(Date.parse(day) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
const every = (days: number, last: string, more: Partial<Watering> & { until?: string } = {}): Watering => ({
  due: {
    on: plus(last, days),
    last,
    postponed: more.until ? { id: 'w', on: last, until: more.until, damp: false } : null,
  } as Watering['due'],
  after: (on) => plus(on, days),
  fineEarly: true,
  ...more,
})
const trip = { startsOn: '2026-06-10', endsOn: '2026-06-20' }
const plan = (watering: Watering, today = '2026-06-10', days = trip) => planWatering(watering, days, today)

it('leaves out what can wait until they are back', () => {
  // Due on the day they're back, when they can water it themselves.
  expect(plan(every(12, '2026-06-08'))).toBeNull()
  expect(plan(every(30, '2026-06-01'))).toBeNull()
})

it('waters what is due before leaving, and again while away if that runs out', () => {
  expect(plan(every(14, '2026-05-20'))).toEqual({ before: 'DUE', away: [] })
  expect(plan(every(4, '2026-06-06'))).toEqual({ before: 'DUE', away: ['2026-06-14', '2026-06-18'] })
})

it('waters a little early only when that saves a visit, and the plant is fine with it', () => {
  // Due on the 14th. Watered on the 10th, it lasts until they're back.
  expect(plan(every(10, '2026-06-04'))).toEqual({ before: 'EARLY', away: [] })
  expect(plan(every(10, '2026-06-04', { fineEarly: false }))).toEqual({ before: null, away: ['2026-06-14'] })
  // Watered only yesterday, so it's still wet.
  expect(plan(every(10, '2026-06-09'))).toEqual({ before: null, away: ['2026-06-19'] })
  // Someone has to come either way.
  expect(plan(every(4, '2026-06-08'))).toEqual({ before: null, away: ['2026-06-12', '2026-06-16'] })
})

it('expects the usual watering until the last days', () => {
  // A month ahead: watered on May 10, 20 and 30, then due on June 9, just before leaving.
  expect(plan(every(10, '2026-04-30'), '2026-05-05')).toEqual({ before: 'DUE', away: [] })
  // Due again two days before, so the last round can do it.
  expect(plan(every(5, '2026-06-03'), '2026-06-04')).toEqual({ before: 'DUE', away: ['2026-06-15'] })
})

it('counts from what was really done once they have left', () => {
  expect(plan(every(4, '2026-06-10'), '2026-06-12')).toEqual({ before: null, away: ['2026-06-14', '2026-06-18'] })
  // Nobody came on the 14th, so it's today.
  expect(plan(every(4, '2026-06-10'), '2026-06-16')).toEqual({ before: null, away: ['2026-06-16'] })
})

it('waits as long as someone put it off', () => {
  expect(plan(every(4, '2026-06-04', { until: '2026-06-12' }))).toEqual({
    before: null,
    away: ['2026-06-12', '2026-06-16'],
  })
})
