import {
  amountsFor,
  mixRecipes,
  potMl,
  suggestSoil,
  wateringHabit,
  type GuideKey,
  type SoilNeeds,
} from '@potluck/shared'
import { describe, expect, it } from 'vitest'

type Plant = SoilNeeds['plants'][number]
const plant = (guide: GuideKey | null, habit: Plant['habit'] = null): Plant => ({ id: guide ?? 'other', guide, habit })
const plain = { diameterMm: 200, material: 'PLASTIC', hasDrainage: true }
const suggest = (plants: Plant[], pot: Partial<SoilNeeds['pot']> = {}, learned = 0) =>
  suggestSoil({ plants, pot: { ...plain, ...pot }, learned })

describe('the mix for a pot', () => {
  it('starts from what the plant likes', () => {
    expect(suggest([plant('golden-pothos')])).toEqual({
      mix: 'STANDARD',
      plantId: 'golden-pothos',
      usual: 'STANDARD',
      why: [],
      others: [],
    })
  })

  it.each<[string, Plant, Partial<SoilNeeds['pot']>, number, string, string[]]>([
    ['soil that stays damp', plant('golden-pothos'), {}, 1, 'CHUNKY', ['STAYS_DAMP']],
    ['no holes', plant('golden-pothos'), { hasDrainage: false }, 0, 'CHUNKY', ['NO_DRAINAGE']],
    ['water before its day', plant('boston-fern', 'WATERED_OFTEN'), {}, 0, 'STANDARD', ['WATERED_OFTEN']],
    ['soil that dries fast', plant('monstera'), {}, -1, 'STANDARD', ['DRIES_FAST']],
    ['long waits for water', plant('golden-pothos', 'WATERED_RARELY'), {}, 0, 'MOISTURE', ['WATERED_RARELY']],
    ['a small terracotta pot', plant('golden-pothos'), { diameterMm: 100, material: 'TERRACOTTA' }, 0, 'MOISTURE', ['SMALL_POROUS']],
  ])('moves one step for %s', (_, one, pot, learned, mix, why) => {
    expect(suggest([one], pot, learned)).toMatchObject({ mix, why })
  })

  it('changes nothing when the reasons pull both ways, or there is no further to go', () => {
    const both = suggest([plant('golden-pothos')], { hasDrainage: false, diameterMm: 100, material: 'TERRACOTTA' })
    expect(both).toMatchObject({ mix: 'STANDARD', why: [] })
    expect(suggest([plant('monstera')], { hasDrainage: false })).toMatchObject({ mix: 'CHUNKY', why: [] })
  })

  it('believes soil checks over how often it is watered', () => {
    expect(suggest([plant('golden-pothos', 'WATERED_RARELY')], {}, 1)).toMatchObject({ why: ['STAYS_DAMP'] })
  })

  it('never makes a succulent or an orchid wetter', () => {
    const thirsty = { diameterMm: 80, material: 'TERRACOTTA' }
    expect(suggest([plant('succulent', 'WATERED_RARELY')], thirsty)).toMatchObject({ mix: 'GRITTY', why: [] })
    expect(suggest([plant('moth-orchid', 'WATERED_RARELY')], thirsty)).toMatchObject({ mix: 'BARK', why: [] })
  })

  it('goes by the one that rots soonest in a shared pot', () => {
    expect(suggest([plant('boston-fern'), plant(null), plant('succulent')])).toMatchObject({
      mix: 'GRITTY',
      plantId: 'succulent',
      others: ['boston-fern'],
    })
  })

  it('leaves out one that likes the suggestion anyway', () => {
    const small = { diameterMm: 100, material: 'TERRACOTTA' }
    expect(suggest([plant('golden-pothos'), plant('boston-fern')], small)).toMatchObject({ mix: 'MOISTURE', others: [] })
  })

  it("says nothing when it doesn't know", () => {
    expect(suggest([])).toBeNull()
    expect(suggest([plant(null), plant('hosta')])).toBeNull()
  })
})

describe('how often a plant is really watered', () => {
  const every = (days: number, times: number) =>
    Array.from({ length: times }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i * days)).toISOString().slice(0, 10))
  const numbers = { days: 10, winterDays: 14 }

  it.each([
    [5, 'WATERED_OFTEN'],
    [10, null],
    // As slow as winter says is no habit.
    [18, null],
    [24, 'WATERED_RARELY'],
  ])('every %i days', (days, habit) => expect(wateringHabit(every(days, 6), numbers)).toBe(habit))

  it('needs a few waits, and counts a day once', () => {
    expect(wateringHabit(every(3, 4), numbers)).toBeNull()
    expect(wateringHabit([...every(3, 4), ...every(3, 4)], numbers)).toBeNull()
    expect(wateringHabit(every(3, 9), null)).toBeNull()
  })
})

describe('how much to mix', () => {
  it('fills a pot', () => {
    // The same examples as in docs/care-guide.md.
    const litres = (inches: number) => Math.round(potMl({ diameterMm: inches * 25.4, heightMm: null }) / 100) / 10
    expect([4, 6, 8, 10].map(litres)).toEqual([0.5, 1.6, 3.7, 7.5])
    expect(potMl({ diameterMm: 150, heightMm: 75 })).toBeLessThan(potMl({ diameterMm: 150, heightMm: null }))
  })

  it('splits it by parts', () => {
    expect(amountsFor(mixRecipes.CHUNKY.parts, 2000).map(({ ml }) => ml)).toEqual([1000, 500, 500])
  })
})
