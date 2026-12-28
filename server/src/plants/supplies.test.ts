import { missingFrom, mixRecipes, nextPot, stockOf } from '@potluck/shared'
import { describe, expect, it } from 'vitest'

const inch = 25.4
const pot = (inches: number | null, more: object = {}) => ({
  type: 'POT',
  diameterMm: inches && Math.round(inches * inch),
  hasDrainage: null as boolean | null,
  ...more,
})

describe('what a recipe is missing', () => {
  const supplies = [
    { name: 'potting mix ', level: 'LOW' as const },
    { name: 'Perlite', level: 'OUT' as const },
  ]
  it('counts what has run out and what was never there, but not what runs low', () => {
    expect(stockOf('Potting mix', supplies)).toBe('LOW')
    expect(missingFrom(mixRecipes.CHUNKY.parts, supplies).map(({ name }) => name)).toEqual(['Orchid bark', 'Perlite'])
  })
})

describe('the next pot', () => {
  it('is the one closest to 2 inches wider', () => {
    const empty = [pot(7), pot(8), pot(12), pot(6), pot(null)]
    expect(nextPot(pot(6), empty)).toBe(empty[1])
    expect(nextPot(pot(6), [empty[0]!])).toBe(empty[0])
  })

  it('has holes, and is made for soil', () => {
    expect(nextPot(pot(6), [pot(8, { hasDrainage: false }), pot(8, { type: 'GLASS' })])).toBeUndefined()
  })

  it("isn't guessed without a width, or when none is close", () => {
    expect(nextPot(pot(null), [pot(8)])).toBeUndefined()
    expect(nextPot(pot(6), [pot(5), pot(6), pot(10)])).toBeUndefined()
  })
})
