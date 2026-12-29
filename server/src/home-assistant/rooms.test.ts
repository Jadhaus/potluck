import { airLevel, airProblems, type Reading } from '@potluck/shared'
import { expect, it } from 'vitest'
import { summarize } from './rooms.js'

const day = (n: number) => new Date(Date.UTC(2026, 0, n))
const read = (state: string) => (Number.isFinite(Number(state)) ? Number(state) : null)

it('counts each reading for as long as it lasted, and not the gaps', () => {
  const changes = [
    { state: '20', at: day(1) },
    { state: '10', at: day(4) },
    { state: 'unavailable', at: day(5) },
    { state: '20', at: day(7) },
  ]
  expect(summarize(changes, read, day(8))).toEqual({ average: 18, low: 10 })
})

it('needs three days of readings for an average', () => {
  expect(summarize([{ state: '20', at: day(1) }], read, day(3))).toEqual({ average: null, low: 20 })
  expect(summarize([], read, day(3))).toEqual({ average: null, low: null })
})

it('takes a bigger change to go back than to start', () => {
  expect(airLevel('TEMPERATURE', 18, null)).toBeNull()
  expect(airLevel('TEMPERATURE', 17.9, null)).toBe('LOW')
  expect(airLevel('TEMPERATURE', 18.9, 'LOW')).toBe('LOW')
  expect(airLevel('TEMPERATURE', 19, 'LOW')).toBeNull()
  expect(airLevel('HUMIDITY', 61, null)).toBe('HIGH')
  expect(airLevel('HUMIDITY', 58, 'HIGH')).toBe('HIGH')
  expect(airLevel('HUMIDITY', 38, 'HIGH')).toBe('LOW')
})

it('says when a room is too cold or too dry for a plant', () => {
  const said = (now: number, more: Partial<Reading> = {}): Reading => ({ now, average: now, low: now, level: null, ...more })
  const bad = { temperature: said(8), humidity: said(30, { level: 'LOW' }) }
  expect(airProblems('boston-fern', bad)).toEqual(['COLD', 'DRY'])
  expect(airProblems('snake-plant', { temperature: said(20), humidity: bad.humidity })).toEqual([])
  expect(airProblems('boston-fern', { temperature: null, humidity: null })).toEqual([])
})
