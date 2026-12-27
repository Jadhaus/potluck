import { describe, expect, it } from 'vitest'
import { containerName, dayWords, inchesToMm } from './words'

const pot = {
  id: 'p',
  name: null,
  type: 'POT',
  material: 'TERRACOTTA',
  diameterMm: inchesToMm(6),
  location: null,
} as const

describe('words', () => {
  it('describes a pot with no name', () => {
    expect(containerName(pot)).toBe('6-inch terracotta pot')
    expect(containerName({ ...pot, material: null, diameterMm: null })).toBe('Pot')
    expect(containerName({ ...pot, name: 'Blue one' })).toBe('Blue one')
  })

  it('never shifts a day by time zone', () => {
    expect(dayWords('2026-03-01')).toMatch(/\b1\b/)
    expect(dayWords('2026-03-01')).toContain('2026')
  })
})
