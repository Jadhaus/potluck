import type { Plant, Propagation } from '@potluck/shared'
import { describe, expect, it } from 'vitest'
import type { Everything } from './api'
import { countTries, rootWords, seasonOf, workedWords } from './tries'

type Ended = NonNullable<Plant['ended']>['how']
let last = 0
const tried = (about: Partial<Propagation> = {}, how?: Ended, parentIds: string[] = []): Plant =>
  ({
    id: String(++last),
    propagation: {
      method: 'STEM_CUTTING',
      medium: 'WATER',
      startedOn: '2026-06-01',
      rootedOn: null,
      readyOn: null,
      pottedOn: null,
      ...about,
    },
    parents: parentIds.map((id) => ({ id, nickname: id, species: null })),
    ended: how ? { on: '2026-08-01', how, notes: null } : null,
  }) as unknown as Plant
const count = (...plants: Plant[]) =>
  countTries({ plants: plants.filter((one) => !one.ended), past: plants.filter((one) => one.ended) } as Everything)
const potted = { rootedOn: '2026-06-15', pottedOn: '2026-07-01' }
const rooted = { rootedOn: '2026-06-15' }

describe('what counts as worked', () => {
  it('is potting up, or leaving alive with roots', () => {
    const { all } = count(tried(potted), tried(potted, 'DIED'), tried(rooted, 'GIVEN_AWAY'), tried(rooted, 'DIED'), tried({}, 'DIED'))
    expect(all).toMatchObject({ worked: 3, finished: 5 })
  })
  it("leaves out the ones still growing, and the ones that left before anyone could tell", () => {
    expect(count(tried(), tried(rooted), tried({}, 'LOST')).all).toMatchObject({ finished: 0, growing: 2, unknown: 1 })
  })
})

describe('groups', () => {
  it('compares media, the most tried first, and leaves out ones never tried', () => {
    const { media } = count(tried({ medium: 'SOIL', ...potted }), tried(potted), tried({}, 'DIED'))
    expect(media.map(({ key, worked, finished }) => [key, worked, finished])).toEqual([
      ['WATER', 1, 2],
      ['SOIL', 1, 1],
    ])
  })
  it('counts a cross for both parents, and keeps the ones with none', () => {
    const { parents } = count(tried(potted, undefined, ['a', 'b']), tried({}, 'DIED', ['a']), tried(potted))
    expect(parents.map(({ key, worked, finished }) => [key, worked, finished])).toEqual([
      ['a', 1, 2],
      ['b', 1, 1],
      [null, 1, 1],
    ])
  })
  it('puts December with the months after it', () => {
    expect(['2026-12-01', '2026-02-28', '2026-03-01', '2026-08-31', '2026-11-30'].map(seasonOf)).toEqual([
      'Dec to Feb',
      'Dec to Feb',
      'Mar to May',
      'Jun to Aug',
      'Sep to Nov',
    ])
  })
})

describe('words', () => {
  it('gives a percentage only from 10 tries', () => {
    const nine = Array.from({ length: 9 }, () => tried(potted))
    expect(workedWords(count(...nine).all)).toBe('9 of 9 worked')
    expect(workedWords(count(...nine, tried({}, 'DIED'), tried({}, 'DIED')).all)).toBe('9 of 11 worked (82%)')
    expect(workedWords(count(tried()).all)).toBe('None finished yet')
  })
  it('takes the middle of the days to root, and says how many it had', () => {
    const after = (day: string) => tried({ rootedOn: day })
    expect(rootWords(count(after('2026-06-11')).all)).toBe('Roots in 10 days (1 timed)')
    expect(rootWords(count(after('2026-06-11'), after('2026-06-15'), after('2026-09-01')).all)).toBe('Roots in about 14 days (3 timed)')
    expect(rootWords(count(after('2026-06-11'), after('2026-06-15')).all)).toBe('Roots in about 12 days (2 timed)')
    expect(rootWords(count(tried()).all)).toBeUndefined()
  })
})
