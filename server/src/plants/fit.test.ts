import { learnDays, limitSteps, recheckDays, fitLimits, fitPot, fitRules, guide, lightLevel, type HouseplantKey, type Light, type PotFacts } from '@potluck/shared'
import { describe, expect, it } from 'vitest'

const inch = 25.4
const pot = (inches: number | null, more: Partial<PotFacts> = {}): PotFacts => ({
  diameterMm: inches && Math.round(inches * inch),
  material: 'PLASTIC',
  soilMix: null,
  light: null,
  ...more,
})
const spot = (window: Light['window'], distance: Light['distance'] = null, growLightHours: number | null = null) => ({
  window,
  distance,
  growLightHours,
})
/** Growing season and winter days for a plant in a pot, at 45 degrees north. */
function days(key: HouseplantKey, facts: PotFacts) {
  const { water, winterWater, mix = 'STANDARD' } = guide[key]
  const { times } = fitPot(facts, mix, 45)
  return [water, winterWater].map(({ days }) => Math.max(1, Math.round((days ?? 0) * times)))
}

describe('watering days for a pot, its soil and its light', () => {
  // The same examples as in docs/care-guide.md.
  it.each<[string, HouseplantKey, PotFacts, number[]]>([
    ['a pothos in a medium plastic pot in bright light', 'golden-pothos', pot(6, { soilMix: 'STANDARD', light: spot('EAST', 'BESIDE') }), [10, 14]],
    ['a pothos in a small terracotta pot', 'golden-pothos', pot(4, { material: 'TERRACOTTA' }), [6, 9]],
    ['a monstera in a large pot of chunky mix, back from the window', 'monstera', pot(10, { soilMix: 'CHUNKY', light: spot('SOUTH', 'AWAY') }), [12, 17]],
    ['a snake plant in cactus mix in a dark corner', 'snake-plant', pot(6, { soilMix: 'GRITTY', light: spot('NONE') }), [32, 45]],
    ['a succulent in regular mix on a sunny sill', 'succulent', pot(4, { soilMix: 'STANDARD', light: spot('SOUTH', 'BESIDE') }), [18, 24]],
    ['a moth orchid in bark', 'moth-orchid', pot(5.5, { soilMix: 'BARK' }), [7, 10]],
    ['a moth orchid in moss', 'moth-orchid', pot(5.5, { soilMix: 'MOSS' }), [11, 16]],
    ['a pothos in a warm, dry room', 'golden-pothos', pot(6, { air: { temperature: 'HIGH', humidity: 'LOW' } }), [8, 11]],
    ['a pothos in a cool room', 'golden-pothos', pot(6, { air: { temperature: 'LOW', humidity: null } }), [11, 15]],
    ['a fern in a tiny terracotta pot in the sun', 'boston-fern', pot(3, { material: 'TERRACOTTA', light: spot('SOUTH', 'BESIDE') }), [2, 4]],
  ])('knows %s', (_, key, facts, expected) => {
    expect(days(key, facts)).toEqual(expected)
  })

  it('changes nothing for what it does not know', () => {
    const unknown = { diameterMm: null, material: null, soilMix: null, light: null }
    expect(fitPot(unknown, 'STANDARD', 45)).toEqual({ by: [], times: 1, limited: false })
    expect(fitPot(pot(null, { material: 'GLAZED_CERAMIC', light: spot(null) }), 'GRITTY', null).by).toEqual([])
  })

  it('never goes past the limits, however much adds up', () => {
    const fast = fitPot(pot(2, { material: 'FABRIC', soilMix: 'GRITTY', light: spot('SOUTH', 'BESIDE') }), 'STANDARD', 45)
    expect(fast).toMatchObject({ times: fitLimits.least, limited: true })
    const slow = fitPot(pot(16, { soilMix: 'MOSS', light: spot('NONE') }), 'BARK', 45)
    expect(slow).toMatchObject({ times: fitLimits.most, limited: true })
  })

  it('says every amount is an estimate, and what it is based on', () => {
    for (const { basis, note, sources } of Object.values(fitRules)) {
      expect(basis).toBe('ESTIMATE')
      expect(note).toBeTruthy()
      expect(sources.length).toBeGreaterThan(0)
    }
  })
})

describe('soil checks', () => {
  // The same examples as in docs/care-guide.md.
  it.each([
    [4, 1, 5],
    [4, 2, 5],
    [4, -1, 3],
    [10, 1, 11],
    [10, 2, 12],
    [10, -1, 9],
    [14, 1, 16],
    [14, 2, 17],
    [14, -1, 12],
    [30, 1, 33],
    [30, 2, 36],
    [30, -1, 27],
    [30, 5, 45],
    [1, -5, 1],
  ])('turns %i days and %i steps into %i', (days, steps, expected) => {
    expect(learnDays(days, steps)).toBe(expected)
  })

  it('stops at half as long or half as long again', () => {
    expect([limitSteps(9), limitSteps(-9), limitSteps(2)]).toEqual([5, -5, 2])
  })

  it('asks again after about a fifth of the wait, and within a week', () => {
    expect([2, 10, 14, 30, 60].map(recheckDays)).toEqual([1, 2, 3, 6, 7])
  })
})

describe('light', () => {
  it('gets dimmer away from the window, and depends on which side the sun is', () => {
    const levels = (window: Light['window'], latitude: number | null = 45) =>
      (['BESIDE', 'NEAR', 'AWAY', 'FAR'] as const).map((distance) => lightLevel(spot(window, distance), latitude))
    expect(levels('SOUTH')).toEqual(['DIRECT', 'BRIGHT', 'MEDIUM', 'LOW'])
    expect(levels('EAST')).toEqual(['BRIGHT', 'MEDIUM', 'LOW', 'LOW'])
    expect(levels('NORTH')).toEqual(['MEDIUM', 'LOW', 'LOW', 'LOW'])
    expect(levels('NORTH', -34)).toEqual(levels('SOUTH'))
    // Which half of the world isn't known, so neither is this.
    expect(levels('SOUTH', null)).toEqual([null, null, null, null])
    expect(levels('WEST', null)).toEqual(levels('EAST'))
  })

  it('counts a grow light that is on long enough, and never as darker', () => {
    expect(lightLevel(spot('NONE', null, 14), null)).toBe('BRIGHT')
    expect(lightLevel(spot('NONE', null, 8), null)).toBe('MEDIUM')
    expect(lightLevel(spot('NONE', null, 3), null)).toBe('LOW')
    expect(lightLevel(spot('SOUTH', 'BESIDE', 14), 45)).toBe('DIRECT')
    expect(lightLevel(spot(null, null, 14), null)).toBe('BRIGHT')
    expect(lightLevel(spot(null, null, 8), null)).toBeNull()
  })
})
