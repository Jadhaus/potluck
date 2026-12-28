import { describe, expect, it } from 'vitest'
import { nextForProblem } from './treating.js'

const date = (day: string) => new Date(`${day}T00:00:00Z`)
const next = (done: string[], more: object = {}) =>
  nextForProblem({
    foundOn: date('2026-06-01'),
    everyDays: 10,
    times: 2,
    outcome: null,
    treatments: done.map((day) => ({ doneOn: date(day) })),
    ...more,
  })

describe('what a problem needs next', () => {
  it('is a treatment right away, then again after the wait, then a look', () => {
    expect(next([])).toEqual({ job: 'TREAT', on: '2026-06-01' })
    expect(next(['2026-06-03'])).toEqual({ job: 'TREAT', on: '2026-06-13' })
    expect(next(['2026-06-13', '2026-06-03'])).toEqual({ job: 'CHECK', on: '2026-06-23' })
  })

  it('is one more treatment when more are planned, and nothing once it ended', () => {
    expect(next(['2026-06-13', '2026-06-03'], { times: 3 })).toEqual({ job: 'TREAT', on: '2026-06-23' })
    expect(next(['2026-06-03'], { outcome: 'GONE' })).toBeNull()
  })
})
