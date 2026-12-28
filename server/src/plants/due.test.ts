import { guide, type Due, type ScheduleNumbers, type Season } from '@potluck/shared'
import { describe, expect, it } from 'vitest'
import { dayLength, earliest, nextDue } from './due.js'

const every = (days: number, winterDays: number | null = null): ScheduleNumbers => ({
  days,
  winterDays,
  pausesInWinter: false,
})
const paused = (days: number): ScheduleNumbers => ({ days, winterDays: null, pausesInWinter: true })
const at = (latitude: number): Season => ({ kind: 'DAY_LENGTH', latitude })
const next = (last: string, numbers: ScheduleNumbers, season: Season | null = at(45), today = last) =>
  nextDue(last, numbers, season, today)
const waits = (last: string, numbers: ScheduleNumbers, season?: Season) => {
  const { on } = next(last, numbers, season)
  return on && (Date.parse(on) - Date.parse(last)) / 86_400_000
}

describe('day length', () => {
  it('is close to the real thing in both halves of the world', () => {
    expect(dayLength('2026-06-21', 45)).toBeCloseTo(15.4, 0)
    expect(dayLength('2026-12-21', 45)).toBeCloseTo(8.6, 0)
    expect(dayLength('2026-12-21', -45)).toBeCloseTo(15.4, 0)
    expect(dayLength('2026-06-21', 80)).toBe(24)
  })
})

describe('the next date', () => {
  it('is a plain count when winter is no different, with no season set', () => {
    expect(next('2026-02-25', every(7), null)).toMatchObject({ on: '2026-03-04', season: 'ALL_YEAR' })
    expect(next('2026-12-01', every(7, 7), null)).toMatchObject({ on: '2026-12-08' })
    expect(next('2026-12-01', every(7, 14), null)).toEqual({ on: null, why: 'NO_SEASON' })
  })

  it('stretches into winter and shrinks again, a little at a time', () => {
    expect(waits('2026-07-01', every(7, 14))).toBe(7)
    expect(waits('2027-01-05', every(7, 14))).toBe(14)
    for (const [last, days] of [['2026-10-10', 11], ['2027-03-01', 9]] as const) {
      expect(waits(last, every(7, 14))).toBe(days)
      expect(next(last, every(7, 14))).toMatchObject({ season: 'BETWEEN' })
    }
    expect(waits('2026-07-01', every(21, 60))).toBe(21)
    expect(waits('2027-01-05', every(21, 60))).toBe(54)
  })

  it('follows the other winter south of the equator, and none on it', () => {
    expect(waits('2026-07-01', every(7, 14), at(-45))).toBe(14)
    expect(waits('2027-01-05', every(7, 14), at(-45))).toBe(7)
    expect(waits('2027-01-05', every(7, 14), at(0))).toBe(7)
  })

  it('works for a plant that needs more in winter', () => {
    expect(waits('2026-07-01', every(14, 7))).toBe(14)
    expect(waits('2027-01-05', every(14, 7))).toBe(7)
  })
})

describe('something that pauses in winter', () => {
  it.each([25, 45, 60, -35])('never comes up in the middle of winter, even when it was already due (%i°)', (latitude) => {
    const midwinter = latitude > 0 ? '2026-12-27' : '2026-06-27'
    for (const last of ['2025-09-15', '2026-03-01', '2026-08-01', '2026-09-15', midwinter]) {
      if (last > midwinter) continue
      const due = nextDue(last, paused(28), at(latitude), midwinter)
      expect(due).toMatchObject({ paused: true })
      expect(due.on! > midwinter).toBe(true)
    }
  })

  it('is due as usual in summer, and once winter is over', () => {
    expect(next('2026-06-01', paused(28))).toMatchObject({ on: '2026-06-29', paused: false, season: 'GROWING' })
    // Missed in the fall, so it's ready as soon as winter ends.
    expect(next('2026-08-01', paused(28), at(45), '2027-04-15')).toMatchObject({ on: '2026-08-29', paused: false })
  })

  it('keeps a yearly spring job in spring', () => {
    let on = '2027-04-15'
    for (let year = 2028; year < 2033; year++) {
      const due = next(on, paused(guide['string-of-pearls'].fertilizer.days), at(45))
      on = due.on ?? ''
      expect(on >= `${year}-02-20` && on < `${year}-06-01`, on).toBe(true)
    }
  })

  it('has no date while winter is switched on by hand', () => {
    expect(next('2026-08-01', paused(28), { kind: 'WINTER' })).toEqual({ on: null, why: 'PAUSED' })
    expect(waits('2026-08-01', paused(28), { kind: 'GROWING' })).toBe(28)
  })
})

describe('a shared pot', () => {
  const on = (day: string, plantId: string) => ({
    plantId,
    due: { ...next(day, every(1), null), on: day, plantId, usual: null, uncounted: [], postponed: null } as Due,
  })
  it('goes by the first date, or the most useful reason for having none', () => {
    const noNumber = { plantId: 'c', due: { on: null, why: 'NO_NUMBER' } as Due }
    expect(earliest([on('2026-03-09', 'a'), noNumber, on('2026-03-02', 'b')])).toMatchObject({
      plantId: 'b',
      uncounted: ['c'],
    })
    expect(earliest([noNumber, { plantId: 'd', due: { on: null, why: 'NEVER_DONE' } }])).toEqual({ on: null, why: 'NEVER_DONE' })
  })
})
