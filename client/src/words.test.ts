import type { Container, Location, Placement, Plant } from '@potluck/shared'
import { describe, expect, it, vi } from 'vitest'
import {
  agoWords,
  dayWords,
  nearDay,
  titleOf,
  describeContainer,
  nameAll,
  pastPlace,
  potFacts,
  saveUnit,
  toMm,
  volumeWords,
  towards,
} from './words'

const pot = {
  id: 'p',
  name: null,
  type: 'POT',
  material: 'TERRACOTTA',
  diameterMm: toMm(6, 'in'),
  location: null,
} as const

describe('words', () => {
  it('describes a pot with no name', () => {
    expect(describeContainer(pot)).toBe('6-inch terracotta pot')
    expect(describeContainer({ ...pot, material: null, diameterMm: null })).toBe('Pot')
    saveUnit('cm')
    expect(describeContainer(pot)).toBe('15.2 cm terracotta pot')
  })

  it('gives amounts to scoop, in one unit for a whole mix', () => {
    expect([30, 120, 237, 600, 2600].map((ml) => volumeWords(ml, 'in'))).toEqual([
      '¼ cup',
      '½ cup',
      '1 cup',
      '2½ cups',
      '11 cups',
    ])
    expect([5000, 1250].map((ml) => volumeWords(ml, 'in', 7500))).toEqual(['5½ quarts', '1¼ quarts'])
    expect([3, 480, 1640].map((ml) => volumeWords(ml, 'cm'))).toEqual(['10 ml', '500 ml', '1.6 litres'])
  })

  it('never shifts a day by time zone', () => {
    expect(dayWords('2026-03-01')).toMatch(/\b1\b/)
    expect(dayWords('2026-03-01')).toContain('2026')
  })

  it('counts recent days, across a clock change too', () => {
    vi.useFakeTimers({ now: new Date(2026, 2, 9, 0, 30) })
    expect(agoWords('2026-03-09')).toBe('today')
    expect(agoWords('2026-03-08')).toBe('yesterday')
    expect(agoWords('2026-03-06')).toBe('3 days ago')
    expect(agoWords('2026-01-01')).toBe(`on ${nearDay('2026-01-01')}`)
    expect(nearDay('2026-01-01')).not.toContain('2026')
    expect(nearDay('2025-01-01')).toBe(dayWords('2025-01-01'))
  })
})

describe('telling pots and plants apart', () => {
  const kitchen: Location = { id: 'k', name: 'Kitchen', environment: 'INDOOR' }
  const office: Location = { id: 'o', name: 'Office', environment: 'INDOOR' }
  const make = (id: string, more: Partial<Container> = {}): Container => ({
    ...pot,
    location: kitchen,
    heightMm: null,
    hasDrainage: null,
    soil: null,
    soilMix: null,
    recipe: null,
    light: null,
    pole: null,
    plants: [],
    lastWatering: null,
    next: null,
    id,
    ...more,
  })
  const stay = (container: Container): Placement => ({
    id: `stay-${container.id}`,
    kind: 'CONTAINER',
    container,
    location: container.location,
    startedOn: '2026-01-01',
    endedOn: null, withClaude: false,
  })
  const inPot = (id: string, nickname: string | null, container: Container): Plant => ({
    id,
    nickname,
    species: 'Epipremnum aureum',
    placement: stay(container),
    lastWatering: null,
    guide: null,
    photo: null,
    photoMonths: null,
    owner: null,
    schedule: { WATER: null, FERTILIZE: null, CHANGE_WATER: null },
    follows: { WATER: null, FERTILIZE: null, CHANGE_WATER: null },
    fit: null,
    growth: null, problems: [],
    propagation: null,
    parents: [],
    ended: null,
    next: null,
  })
  const all = (containers: Container[], plants: Plant[] = []) => ({
    locations: [kitchen, office],
    containers,
    plants,
    past: [],
    season: null,
    recipes: [],
    supplies: [], trip: null,
  })
  const potNames = (containers: Container[], plants?: Plant[]) => [
    ...nameAll(all(containers, plants)).pots.values(),
  ]

  it('keeps only the number in a title, because the room and size are under it', () => {
    const [a, b, c] = [make('a'), make('b'), make('c', { location: office })]
    const home = all([a, b, c], [inPot('1', 'Basil', a), inPot('2', 'Basil', b), inPot('3', 'Basil', c)])
    expect(titleOf('1', home)).toEqual({ name: 'Basil', tie: '1 of 2' })
    expect(titleOf('3', home)).toEqual({ name: 'Basil', tie: undefined })
  })

  it('names pots by what is in them, or where they are', () => {
    const [a, b, c, d, e] = ['a', 'b', 'c', 'd', 'e'].map((id) => make(id)) as [
      Container,
      Container,
      Container,
      Container,
      Container,
    ]
    const basket = make('f', { type: 'HANGING_BASKET', location: null })
    const named = make('g', { name: 'Blue one' })
    const plants = [
      inPot('1', 'Basil', a),
      inPot('2', 'Fern', b),
      inPot('3', 'Ivy', b),
      inPot('4', 'Zed', c),
      inPot('5', 'Pearl', c),
      inPot('6', 'Monty', c),
      inPot('7', null, d),
    ]
    expect(potNames([a, b, c, d, e, basket, named], plants)).toEqual([
      'Pot with Basil',
      'Pot with Fern and Ivy',
      'Pot with Zed and 2 more',
      'Pot with Epipremnum aureum',
      'Empty pot (Kitchen)',
      'Empty 6-inch terracotta hanging basket',
      'Blue one',
    ])
  })

  it('adds only what sets matching pots apart, then a number', () => {
    expect(potNames([make('a'), make('b', { material: 'PLASTIC' }), make('c')])).toEqual([
      'Empty pot (Kitchen, 6-inch terracotta, 1 of 2)',
      'Empty pot (Kitchen, 6-inch plastic)',
      'Empty pot (Kitchen, 6-inch terracotta, 2 of 2)',
    ])
    const bare = { material: null, diameterMm: null, location: null }
    expect(potNames([make('a', bare), make('b', bare)])).toEqual([
      'Empty pot (1 of 2)',
      'Empty pot (2 of 2)',
    ])
    const [a, b] = [make('a'), make('b', { location: office })]
    expect(potNames([a, b], [inPot('1', 'Basil', a), inPot('2', 'Basil', b)])).toEqual([
      'Pot with Basil (Kitchen)',
      'Pot with Basil (Office)',
    ])
    expect(potNames([make('a', { name: 'Blue' }), make('b', { name: 'Blue' })])).toEqual([
      'Blue (1 of 2)',
      'Blue (2 of 2)',
    ])
  })

  it('gives plants with the same name different names', () => {
    const [a, b] = [make('a'), make('b', { location: office })]
    const plants = [inPot('1', null, a), inPot('2', null, a), inPot('3', null, b)]
    expect([...nameAll(all([a, b], plants)).plants.values()]).toEqual([
      'Epipremnum aureum (Kitchen, 1 of 2)',
      'Epipremnum aureum (Kitchen, 2 of 2)',
      'Epipremnum aureum (Office)',
    ])
  })

  it("doesn't repeat in the facts what the name already says", () => {
    const [full, empty, lost] = [make('a'), make('b'), make('c', { location: null })]
    const plants = [inPot('1', 'Basil', full)]
    expect(potFacts(full, plants)).toEqual(['6-inch terracotta pot', 'Kitchen'])
    expect(potFacts(empty, plants)).toEqual(['6-inch terracotta pot'])
    expect(potFacts(lost, plants)).toEqual([])
    const outside = { ...kitchen, name: 'Balcony', environment: 'OUTDOOR' } as const
    expect(potFacts(make('d', { location: outside }), plants)).toContain('Balcony (outdoors)')
  })

  it('says where a plant went by the name the pot had before', () => {
    const [a, b, named] = [make('a'), make('b'), make('c', { name: 'Blue one' })]
    const before = all([a, b, named], [inPot('1', 'Basil', a)])
    expect(towards(stay(a), before)).toBe('to the pot with Basil')
    expect(towards(stay(b), before)).toBe('to the empty pot (Kitchen)')
    expect(towards(stay(named), before)).toBe('to Blue one')
  })

  it("tells identical pots apart in a plant's past, without rewriting it", () => {
    const pots = ['a', 'b', 'c', 'd'].map((id) => make(id)) as [
      Container,
      Container,
      Container,
      Container,
    ]
    const now = all(pots, [inPot('1', 'Basil', pots[0]), inPot('2', 'Fern', pots[1])])
    expect(pots.map((container) => pastPlace(stay(container), '1', now))).toEqual([
      { name: '6-inch terracotta pot', facts: ['Kitchen', 'Its pot now'] },
      { name: '6-inch terracotta pot', facts: ['Kitchen', 'Now with Fern'] },
      { name: '6-inch terracotta pot (1 of 2)', facts: ['Kitchen', 'Now empty'] },
      { name: '6-inch terracotta pot (2 of 2)', facts: ['Kitchen', 'Now empty'] },
    ])
  })
})
