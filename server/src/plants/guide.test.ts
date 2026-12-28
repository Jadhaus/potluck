import { findGuide, fitRules, guide, guideKeys, poleGuide, type GuideFact } from '@potluck/shared'
import { describe, expect, it } from 'vitest'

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
      ]),
    )
  })

  it.each(guideKeys)('says where every value for %s came from', (key) => {
    const { dryness, winterDryness, water, winterWater, fertilizer, winterFertilizer, strength } =
      guide[key]
    const facts: (GuideFact | undefined)[] = [
      dryness, winterDryness, water, winterWater, fertilizer, winterFertilizer, strength,
    ]
    for (const fact of facts) {
      if (!fact) continue
      expect(fact.sources.length).toBeGreaterThan(0)
      for (const { url } of fact.sources) expect(url).toMatch(/^https:\/\//)
      // Anything a source doesn't simply say has to explain itself.
      if (fact.basis !== 'SOURCE') expect(fact.note).toBeTruthy()
    }
    expect(winterWater.days).toBeGreaterThan(water.days)
  })

  it('uses only sources whose terms were checked', () => {
    const links = JSON.stringify([guide, fitRules, poleGuide]).matchAll(/https:\/\/([^/"]+)/g)
    expect([...new Set([...links].map(([, host]) => host))].sort()).toEqual([
      'ag.purdue.edu',
      'extension.illinois.edu',
      'extension.psu.edu',
      'extension.umd.edu',
      'homegarden.cahnr.uconn.edu',
      'hort.extension.wisc.edu',
      'libguides.nybg.org',
      'planttalk.colostate.edu',
      'www.rhs.org.uk',
      'yardandgarden.extension.iastate.edu',
    ])
  })

  it('gives each name to one entry', () => {
    const names = guideKeys.flatMap((key) => [...guide[key].names])
    expect(new Set(names).size).toBe(names.length)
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
    ['Succulent', null],
    ['', null],
    [null, 'Hoya the Great'],
  ])("doesn't guess for %s, called %s", (species, nickname) => {
    expect(findGuide(species, nickname)).toBeNull()
  })
})
