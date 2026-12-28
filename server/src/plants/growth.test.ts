import type { ScheduleNumbers, Season } from '@potluck/shared'
import { describe, expect, it } from 'vitest'
import { nextDue, type Growth } from './due.js'
import { growthNow, wakingTime } from './growth.js'

const at = (latitude: number): Season => ({ kind: 'DAY_LENGTH', latitude })
const water: ScheduleNumbers = { days: 7, winterDays: 14, pausesInWinter: false }
const food: ScheduleNumbers = { days: 28, winterDays: null, pausesInWinter: true }
const seen = (on: string): Growth => ({ on, growing: true })
const notYet = (on: string): Growth => ({ on, growing: false })

describe('new growth', () => {
  it('ends winter for that plant from that day', () => {
    const due = (growth: Growth | null, last = '2027-02-01') => nextDue(last, water, at(45), '2027-02-03', growth)
    expect(due(null)).toMatchObject({ on: '2027-02-15', winterNow: true })
    expect(due(seen('2027-02-01'))).toMatchObject({ on: '2027-02-08', season: 'GROWING', winterNow: false })
    // The days before it still count as winter.
    expect(due(seen('2027-02-03'))).toMatchObject({ season: 'BETWEEN', on: '2027-02-09' })
    const feed = (growth: Growth | null) => nextDue('2026-11-01', food, at(45), '2027-02-03', growth)
    expect(feed(null)).toMatchObject({ paused: true })
    expect(feed(seen('2027-02-03'))).toMatchObject({ paused: false })
  })

  it("doesn't last into the next winter", () => {
    const later = (growth: Growth | null, latitude = 45, last = '2027-12-01') =>
      nextDue(last, water, at(latitude), last, growth)
    expect(later(seen('2027-02-01'))).toEqual(later(null))
    // Seen before New Year, it counts until the days get shorter that summer.
    expect(nextDue('2027-02-01', water, at(45), '2027-02-01', seen('2026-12-28'))).toMatchObject({ on: '2027-02-08' })
    expect(later(seen('2027-08-01'), -45, '2028-06-25')).toEqual(later(null, -45, '2028-06-25'))
  })

  it('keeps a plant in winter for two more weeks when there was none yet', () => {
    const due = (last: string, growth: Growth | null) => nextDue(last, water, at(45), last, growth)
    expect(due('2027-03-20', null)).toMatchObject({ on: '2027-03-28' })
    expect(due('2027-03-20', notYet('2027-03-20'))).toMatchObject({ on: '2027-04-03', winterNow: true })
    expect(due('2027-04-10', notYet('2027-03-20'))).toMatchObject({ on: '2027-04-17' })
  })
})

describe('asking about new growth', () => {
  it('is only possible while the days get longer, in either half of the world', () => {
    const open = (day: string, season: Season | null = at(45)) => wakingTime(day, season) !== null
    expect(['2026-12-20', '2026-12-21', '2027-02-01', '2027-04-10', '2027-05-01'].map((day) => open(day))).toEqual([
      false, true, true, true, false,
    ])
    expect(['2027-02-01', '2027-07-01', '2027-11-01'].map((day) => open(day, at(-45)))).toEqual([false, true, false])
    expect(open('2027-02-01', at(0))).toBe(false)
    expect(open('2027-02-01', { kind: 'WINTER' })).toBe(false)
    expect(open('2027-02-01', null)).toBe(false)
  })

  it('starts once winter is nearly over, and stops with an answer', () => {
    const now = (today: string, growth: Growth | null = null, numbers = [water, food]) =>
      growthNow(growth, numbers, at(45), today)
    expect(now('2027-01-10')).toEqual({ answer: null, ask: false })
    expect(now('2027-02-20')).toEqual({ answer: null, ask: true })
    expect(now('2027-02-20', seen('2027-01-10'))).toMatchObject({ ask: false, answer: { askAgain: null } })
    expect(now('2027-02-20', notYet('2027-02-10'))).toMatchObject({ ask: false, answer: { askAgain: '2027-02-24' } })
    expect(now('2027-02-24', notYet('2027-02-10'))).toMatchObject({ ask: true })
    // Last year's says nothing about this one.
    expect(now('2027-02-20', seen('2026-02-10'))).toEqual({ answer: null, ask: true })
    expect(now('2027-02-20', null, [{ ...water, winterDays: 7 }])).toBeNull()
    expect(now('2027-06-01')).toBeNull()
  })
})
