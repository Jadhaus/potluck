import {
  apartAdvice,
  problemGuide,
  earlyDays,
  findGuide,
  fineEarly,
  fitRules,
  guide,
  guideKeys,
  houseplant,
  mixRecipes,
  nextPotSize,
  place,
  poleGuide,
  safetyOf,
  suitedMix,
  type GardenEntry,
  type GuideEntry,
  type GuideFact,
} from '@potluck/shared'
import { describe, expect, it } from 'vitest'

/** Each has a source, and anything a source doesn't simply say explains itself. */
function expectSources(facts: (GuideFact | undefined)[]) {
  for (const fact of facts) {
    if (!fact) continue
    expect(fact.sources.length).toBeGreaterThan(0)
    for (const { url } of fact.sources) expect(url).toMatch(/^https:\/\//)
    if (fact.basis !== 'SOURCE') expect(fact.note).toBeTruthy()
  }
}

describe('the care guide', () => {
  it('keeps every key a plant may already have', () => {
    // Add new keys here. Never take one out.
    expect(guideKeys).toEqual(
      expect.arrayContaining([
        'golden-pothos',
        'monstera',
        'spider-plant',
        'snake-plant',
        'zz-plant',
        'boston-fern',
        'moth-orchid',
        'fiddle-leaf-fig',
        'rubber-plant',
        'prayer-plant',
        'calathea',
        'hoya',
        'peperomia',
        'succulent',
        'string-of-pearls',
        'string-of-hearts',
        'ponytail-palm',
        'burros-tail',
        'philodendron',
        'satin-pothos',
        'monstera-adansonii',
        'mini-monstera',
        'money-tree',
        'anthurium',
        'african-milk-tree',
        'desert-cactus',
        'elephant-ear',
        'fishbone-prayer-plant',
        'woolly-senecio',
        'clog-plant',
        'dendrobium',
        'norway-maple',
        'sawara-cypress',
        'hosta',
        'common-lilac',
        'tulip',
        'slender-speedwell',
      ]),
    )
  })

  it.each(guideKeys)('says where every value for %s came from', (key) => {
    const entry: GuideEntry | GardenEntry = guide[key]
    if (entry.garden) return expectSources([entry.watering, entry.feeding])
    const { dryness, winterDryness, water, winterWater, fertilizer, winterFertilizer, strength } =
      entry
    expectSources([
      dryness, winterDryness, water, winterWater, fertilizer, winterFertilizer, strength,
    ])
    expect(winterWater.days).toBeGreaterThan(water.days)
  })

  it.each(guideKeys)('says where %s does well, and never guesses that it is safe', (key) => {
    const { light, warmth, coldest, humidity, people, pets } = place[key]
    expectSources([light, warmth, coldest, humidity])
    for (const safety of [people, pets]) {
      if (safety.is === 'UNKNOWN') continue
      expectSources([safety])
      if (safety.is === 'NOT_TOXIC') expect(safety.basis).toBe('SOURCE')
    }
    if (warmth) {
      expect(warmth.to).toBeGreaterThan(warmth.from)
      expect(coldest.f).toBeLessThanOrEqual(warmth.from)
    }
    // Indoor plants all come from somewhere warm, and garden plants live through frost.
    if (houseplant(key)) expect(coldest.f).toBeGreaterThan(32)
    else expect(coldest.f).toBeLessThan(32)
  })

  it.each(guideKeys)('says which soil suits %s, if it lives in a pot', (key) => {
    if (houseplant(key)) expect(suitedMix(key)).toBeDefined()
    else expect(suitedMix(key)).toBeUndefined()
    expectSources([suitedMix(key)])
  })

  it('says where every soil recipe came from', () => expectSources(Object.values(mixRecipes)))

  it('uses only sources whose terms were checked', () => {
    const links = JSON.stringify([problemGuide, apartAdvice, guide, place, fitRules, poleGuide, mixRecipes, nextPotSize, guideKeys.map(suitedMix)]).matchAll(/https:\/\/([^/"]+)/g)
    expect([...new Set([...links].map(([, host]) => host))].sort()).toEqual([
      'ag.purdue.edu',
      'entomology.mgcafe.uky.edu',
      'extension.colostate.edu',
      'extension.illinois.edu',
      'extension.psu.edu',
      'extension.umd.edu',
      'extension.umn.edu',
      'hgic.clemson.edu',
      'homegarden.cahnr.uconn.edu',
      'hort.extension.wisc.edu',
      'libguides.nybg.org',
      'planttalk.colostate.edu',
      'web.extension.illinois.edu',
      'www.rhs.org.uk',
      'yardandgarden.extension.iastate.edu',
    ])
  })

  it('gives each name to one entry', () => {
    const names = guideKeys.flatMap((key) => [...guide[key].names])
    expect(new Set(names).size).toBe(names.length)
  })

  it.each([
    // Picked by hand for another kind: warnings still count, and "non-toxic" doesn't.
    ['Asparagus setaceus', 'boston-fern', 'UNKNOWN'],
    ['Asparagus setaceus', 'golden-pothos', 'HARMFUL'],
    ['Nephrolepis exaltata', 'boston-fern', 'NOT_TOXIC'],
    [null, 'boston-fern', 'NOT_TOXIC'],
    // Nobody picked a guide, but the species names one.
    ['Epipremnum aureum', null, 'HARMFUL'],
    ['Asparagus setaceus', null, 'UNKNOWN'],
    [null, null, 'UNKNOWN'],
  ] as const)('says whether %s with the guide %s is harmful to pets', (species, guide, is) => {
    expect(safetyOf({ species, guide }, 'pets').is).toBe(is)
  })

  it.each([
    ['Epipremnum aureum', null, 'golden-pothos'],
    ["epipremnum  aureum 'Marble Queen'", null, 'golden-pothos'],
    ['Devil’s Ivy', null, 'golden-pothos'],
    ['Fiddle leaf fig', null, 'fiddle-leaf-fig'],
    ['Nephrolepis exaltata ‘Bostoniensis’', null, 'boston-fern'],
    ['Hoya carnosa', null, 'hoya'],
    [null, 'Snake plant', 'snake-plant'],
    // Close relatives and lookalikes each get their own.
    ['Scindapsus pictus ‘Argyraeus’', null, 'satin-pothos'],
    ["Monstera 'Monkey Mask'", null, 'monstera-adansonii'],
    ['Monstera adansonii', null, 'monstera-adansonii'],
    ['Rhaphidophora tetrasperma', null, 'mini-monstera'],
    ['Philodendron hederaceum', null, 'philodendron'],
    [null, 'Heart-Leaf Philodendron', 'philodendron'],
    ['Pachira aquatica', null, 'money-tree'],
    [null, 'Donkey’s tail', 'burros-tail'],
    ['Alocasia × calidora', null, 'elephant-ear'],
    ['Ctenanthe burle-marxii', null, 'fishbone-prayer-plant'],
    ['Senecio haworthii', null, 'woolly-senecio'],
    [null, 'Clog Plant', 'clog-plant'],
    ['Dendrobium bigibbum', null, 'dendrobium'],
    ['Acer platanoides', null, 'norway-maple'],
    ["Acer platanoides 'Crimson King'", null, 'norway-maple'],
    ["Chamaecyparis pisifera 'Golden Mop'", null, 'sawara-cypress'],
    ['Hosta sieboldiana', null, 'hosta'],
    ['Syringa vulgaris', null, 'common-lilac'],
    ['Tulipa gesneriana', null, 'tulip'],
    ['Veronica filiformis', null, 'slender-speedwell'],
    // The species decides, whatever it's called.
    ['Ficus lyrata', 'Monstera', 'fiddle-leaf-fig'],
  ])('knows %s, called %s', (species, nickname, key) => {
    expect(findGuide(species, nickname)).toBe(key)
  })

  it.each([
    ['Money tree', null],
    ['Elephant ear', null],
    ['Goldfish plant', null],
    ['Dendrobium nobile', null],
    ['Dendrobium', null],
    ['Jade plant', null],
    ['Thaumatophyllum bipinnatifidum', null],
    ['Christmas cactus', null],
    ['Asparagus fern', null],
    ['Dracaena marginata', null],
    ['Ficus benjamina', null],
    ['Acer palmatum', null],
    ['Syringa pubescens', null],
    ['Veronica spicata', null],
    ['Succulent', null],
    ['', null],
    [null, 'Hoya the Great'],
  ])("doesn't guess for %s, called %s", (species, nickname) => {
    expect(findGuide(species, nickname)).toBeNull()
  })
})

describe('water a little early', () => {
  it('is never suggested for a plant whose guide says to let the soil dry out', () => {
    const driesOut = /(completely|nearly) dry/
    for (const key of guideKeys) {
      const entry: GuideEntry | GardenEntry = guide[key]
      if ('garden' in entry) {
        expect(fineEarly(key, false), key).toBe(false)
        continue
      }
      if (driesOut.test(entry.dryness.when)) {
        expect(fineEarly(key, false), key).toBe(false)
        expect(fineEarly(key, true), key).toBe(false)
      }
      if (entry.winterDryness && driesOut.test(entry.winterDryness.when)) {
        expect(fineEarly(key, true), key).toBe(false)
      }
    }
    expect(fineEarly('spider-plant', true)).toBe(true)
    expect(fineEarly(null, false)).toBe(false)
  })

  it('means a fifth of the wait, from 1 day to 3', () => {
    expect([3, 5, 10, 14, 15, 40].map(earlyDays)).toEqual([1, 1, 2, 2, 3, 3])
  })
})
