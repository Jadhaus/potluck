import type { Plant, Problem } from '@potluck/shared'
import { describe, expect, it } from 'vitest'
import type { Everything } from './api'
import { isReady, listSteps, neighbours, problemFacts, problemStatus } from './Problems'
import { today } from './words'

const problem = (more: Partial<Problem> = {}): Problem => ({
  id: 'mites',
  kind: 'SPIDER_MITES',
  name: null,
  on: '2026-01-01',
  notes: null,
  treatment: null,
  everyDays: 10,
  times: 2,
  apart: false,
  treatments: [],
  nearbyOn: null,
  ended: null,
  next: { job: 'TREAT', on: '2026-01-01' },
  ...more,
})
const plant = (id: string, pot: string | undefined, room: string | undefined, problems: Problem[] = []) =>
  ({
    id,
    problems,
    placement: { container: pot ? { id: pot } : null, location: room ? { id: room } : null },
  }) as Plant

describe('problems', () => {
  it('stay on Today once treated, so it can be undone', () => {
    const treated = problem({
      id: 'treated',
      treatments: [{ id: 't', on: today(), by: null }],
      next: { job: 'TREAT', on: '2999-01-01' },
    })
    const later = problem({ id: 'later', next: { job: 'CHECK', on: '2999-01-01' } })
    const gone = problem({ id: 'gone', ended: { how: 'GONE', on: '2026-01-02' }, next: null })
    const steps = listSteps([plant('ivy', 'a', 'x', [problem(), treated, later, gone])])
    expect(steps.map((step) => [step.problem.id, isReady(step), step.done])).toEqual([
      ['mites', true, undefined],
      ['treated', false, 't'],
      ['later', false, undefined],
    ])
  })

  it('say what a pot has once, and that something is kept apart', () => {
    const scale = problem({ id: 'scale', kind: 'SCALE', apart: true })
    expect(problemFacts([plant('a', 'p', 'x', [problem()]), plant('b', 'p', 'x', [problem(), scale])])).toBe(
      'Spider mites and scale, kept apart',
    )
    expect(problemFacts([plant('a', 'p', 'x', [{ ...scale, ended: { how: 'GONE', on: '2026-01-02' } }])])).toBeUndefined()
    expect(problemStatus(problem())).toBe('Ready to treat, spider mites')
    expect(problemStatus(problem({ kind: 'OTHER', next: { job: 'CHECK', on: '2026-01-01' } }))).toBe(
      "See if it's gone, an unknown problem",
    )
  })

  it('look at the same pot first, then the room, and only the pot when it spreads through soil', () => {
    const sick = plant('sick', 'p', 'x', [problem()])
    const plants = [
      plant('roommate', 'q', 'x'),
      plant('potmate', 'p', 'x'),
      plant('elsewhere', 'r', 'y'),
      plant('known', 's', 'x', [problem({ id: 'other' })]),
      sick,
    ]
    const near = (one: Problem, of = sick) => neighbours(of, one, { plants } as Everything).map(({ id }) => id)
    expect(near(problem())).toEqual(['potmate', 'roommate'])
    expect(near(problem({ kind: 'ROOT_ROT' }))).toEqual(['potmate'])
    // No room set says nothing about what's beside it.
    expect(near(problem(), plant('lost', undefined, undefined))).toEqual([])
  })
})
