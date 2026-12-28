/**
 * Where each plant in the care guide does well, and whether it's harmful. See docs/care-guide.md
 * before changing it.
 *
 * Safety follows two rules. "Not toxic" is only ever about the plant its source names, never a
 * relative. A warning can cover more than its source names, because a wrong one does no harm.
 */
import { findGuide, guide, type GuideKey } from './guide.js'
import {
  adansoniiRhs,
  alocasiaRhs,
  anthuriumRhs,
  burroWisconsin,
  cactiRhs,
  calatheaRhs,
  ctenantheRhs,
  dendrobiumRhs,
  cypressPenn,
  euphorbiaRhs,
  estimate,
  fernRhs,
  fernWisconsin,
  figsRhs,
  harmfulRhs,
  heartsRhs,
  heartsWisconsin,
  hostaIllinois,
  hostaRhs,
  hoyaIowa,
  hoyaRhs,
  lilacIllinois,
  lilacIowa,
  mapleIllinois,
  monsteraPenn,
  monsteraRhs,
  nematanthusRhs,
  nybg,
  orchidRhs,
  pachiraRhs,
  pearlsRhs,
  pearlsWisconsin,
  peperomiaRhs,
  petsMaryland,
  philodendronIowa,
  philodendronRhs,
  poisonousIllinois,
  ponytailRhs,
  ponytailWisconsin,
  portodoraRhs,
  pothosPenn,
  pothosRhs,
  purdueFern,
  rubberRhs,
  safeUconn,
  satinRhs,
  senecioRhs,
  snakeIllinois,
  snakePenn,
  snakeRhs,
  speedwellMaryland,
  speedwellRhs,
  spiderWisconsin,
  springPlantsPenn,
  stated,
  succulentIllinois,
  succulentIowa,
  tulipIowa,
  tulipPageRhs,
  tulipRhs,
  uconnMonstera,
  workedOut,
  zzIowa,
  zzRhs,
  type GuideFact,
  type GuideSource,
} from './sources.js'

export type Safety =
  | (GuideFact & { is: 'HARMFUL' | 'IRRITANT' | 'NOT_TOXIC' })
  /** No source we can use says. Never the same as safe. */
  | { is: 'UNKNOWN'; note?: string }

/** Every temperature is in whole degrees Fahrenheit, as most of the sources give it. */
export interface Place {
  light: GuideFact & { when: string }
  /** The range it likes. Missing when no source gives one. */
  warmth?: GuideFact & { from: number; to: number }
  /** The lowest that's safe. For a garden plant, the coldest winter it lives through. */
  coldest: GuideFact & { f: number }
  /** Missing when no source says, and for garden plants. */
  humidity?: GuideFact & { level: 'DRY' | 'AVERAGE' | 'HUMID' }
  people: Safety
  /** Cats and dogs. */
  pets: Safety
  /** What other sources say instead. */
  differs?: (GuideSource & { says: string })[]
}

const unknown = { is: 'UNKNOWN' } as const
const harmful = (...sources: GuideSource[]) => ({ is: 'HARMFUL' as const, ...stated(...sources) })
const notToxic = (...sources: GuideSource[]) => ({ is: 'NOT_TOXIC' as const, ...stated(...sources) })
/** The page says it's toxic, without saying who to. */
const harmfulToAnyone = (...sources: GuideSource[]) => ({
  is: 'HARMFUL' as const,
  ...workedOut("From being toxic to eat. The source doesn't mention pets.", ...sources),
})

const brightIndirect = 'Bright, but no direct sun'
const asLowAs = (f: number, ...sources: GuideSource[]) => ({ f, ...stated(...sources) })
/** The RHS rates plants by a range of lowest temperatures. Its warm end is the safer one. */
const fromRating = (f: 50 | 59, ...sources: GuideSource[]) => ({
  f,
  ...workedOut(
    f === 59
      ? 'From its hardiness rating, for lows of 10 to 15 °C. This is the warm end.'
      : 'From its hardiness rating, for lows of 5 to 10 °C. This is the warm end.',
    ...sources,
  ),
})
/** The coldest winters in a USDA zone. */
const fromZone = (zone: 3 | 4, ...sources: GuideSource[]) => ({
  f: zone === 3 ? -40 : -30,
  ...workedOut(`From growing in USDA zone ${zone} and warmer.`, ...sources),
})
const dryForSucculents = {
  level: 'DRY' as const,
  ...workedOut('From general advice for succulents.', succulentIowa),
}
const asPhilodendron = (...sources: GuideSource[]) =>
  workedOut(
    'From advice for philodendrons. The page says this close relative does well in the same conditions.',
    ...sources,
  )

const places = {
  'golden-pothos': {
    light: {
      when: brightIndirect,
      ...stated(nybg('pothos'), pothosPenn),
      note: 'It copes with low light, but pale patterns can fade.',
    },
    warmth: { from: 65, to: 80, ...stated(nybg('pothos')) },
    coldest: asLowAs(55, nybg('pothos')),
    humidity: { level: 'AVERAGE', ...stated(nybg('pothos')) },
    people: harmful(pothosPenn, pothosRhs),
    pets: harmful(pothosPenn),
  },
  monstera: {
    light: {
      when: brightIndirect,
      ...stated(monsteraPenn, nybg('monstera')),
    },
    warmth: { from: 60, to: 85, ...stated(monsteraPenn) },
    coldest: fromRating(59, monsteraRhs),
    humidity: { level: 'HUMID', ...stated(monsteraPenn, monsteraRhs), note: 'Above 50% is best.' },
    people: { ...harmful(monsteraPenn, monsteraRhs), note: 'Only fully ripe fruit is safe to eat.' },
    pets: harmful(monsteraPenn, monsteraRhs),
    differs: [{ ...uconnMonstera, says: 'It can be outside in summer if it stays above 45 °F (7 °C).' }],
  },
  'spider-plant': {
    light: {
      when: 'Medium to bright, but no direct sun',
      ...stated(spiderWisconsin, nybg('spiderplant')),
    },
    coldest: asLowAs(50, nybg('spiderplant')),
    humidity: { level: 'AVERAGE', ...stated(spiderWisconsin) },
    people: { ...notToxic(poisonousIllinois), note: "The list doesn't say who for." },
    pets: {
      is: 'UNKNOWN',
      note: "It's listed as non-toxic, but the list doesn't say if that includes cats and dogs.",
    },
  },
  'snake-plant': {
    light: {
      when: 'Bright is best, low is fine',
      ...stated(snakePenn, snakeRhs),
      note: 'Keep it out of hot midday sun.',
    },
    warmth: { from: 60, to: 75, ...stated(snakeRhs) },
    coldest: asLowAs(55, nybg('snakeplant')),
    humidity: { level: 'DRY', ...stated(snakeRhs, snakeIllinois) },
    people: harmful(snakeRhs),
    pets: harmful(snakePenn, snakeRhs),
    differs: [{ ...poisonousIllinois, says: "It's non-toxic." }],
  },
  'zz-plant': {
    light: {
      when: brightIndirect,
      ...stated(nybg('zzplant'), zzIowa),
      note: 'It copes with very low light.',
    },
    warmth: { from: 70, to: 85, ...stated(nybg('zzplant')) },
    coldest: fromRating(59, zzRhs),
    humidity: {
      level: 'AVERAGE',
      ...workedOut('From not needing misting.', nybg('zzplant')),
    },
    people: harmful(zzIowa, zzRhs),
    pets: harmful(zzIowa, zzRhs),
  },
  'boston-fern': {
    light: { when: 'Medium to bright, but no direct sun', ...stated(fernWisconsin) },
    coldest: {
      f: 50,
      ...estimate(
        'Its hardiness rating is for lows of 10 to 15 °C, and another source protects it from the low 40s °F. It likes cool nights, so this is between them.',
        fernWisconsin,
        fernRhs,
      ),
    },
    humidity: { level: 'HUMID', ...stated(purdueFern, fernWisconsin), note: '40 to 50% is best.' },
    people: notToxic(safeUconn, poisonousIllinois),
    pets: notToxic(petsMaryland),
  },
  'moth-orchid': {
    light: { when: brightIndirect, ...stated(orchidRhs, nybg('phalaenopsis')) },
    warmth: {
      from: 65,
      to: 85,
      ...stated(nybg('phalaenopsis')),
      note: 'This is for daytime. Cooler nights help it flower.',
    },
    coldest: asLowAs(60, orchidRhs),
    humidity: { level: 'HUMID', ...stated(nybg('phalaenopsis')), note: 'At least 50%.' },
    people: { is: 'UNKNOWN', note: "Some orchids are listed as safe, but this one isn't named." },
    pets: unknown,
  },
  'fiddle-leaf-fig': {
    light: { when: 'Very bright, but no direct sun', ...stated(nybg('fiddleleaffig')) },
    warmth: { from: 65, to: 75, ...stated(nybg('fiddleleaffig')) },
    coldest: { ...asLowAs(55, figsRhs), note: 'For indoor figs in general.' },
    humidity: { level: 'AVERAGE', ...stated(nybg('fiddleleaffig')), note: 'Above 40%.' },
    people: { is: 'IRRITANT', ...stated(safeUconn, figsRhs), note: 'The rest is listed as non-toxic.' },
    pets: unknown,
  },
  'rubber-plant': {
    light: { when: brightIndirect, ...stated(rubberRhs, figsRhs) },
    coldest: { ...asLowAs(55, figsRhs), note: 'For indoor figs in general.' },
    humidity: { level: 'HUMID', ...stated(figsRhs), note: 'For indoor figs in general.' },
    people: {
      is: 'HARMFUL',
      ...workedOut(
        'One source calls it poisonous, in an article about pets. The other says the sap can irritate skin.',
        petsMaryland,
        figsRhs,
      ),
    },
    pets: harmful(petsMaryland),
  },
  'prayer-plant': {
    light: { when: 'Some shade, no direct sun', ...stated(nybg('prayerplant')) },
    warmth: { from: 65, to: 70, ...stated(nybg('prayerplant')) },
    coldest: asLowAs(55, nybg('prayerplant')),
    humidity: { level: 'HUMID', ...stated(nybg('prayerplant')), note: 'Well above 50%.' },
    people: notToxic(safeUconn, poisonousIllinois),
    pets: {
      is: 'UNKNOWN',
      note: "It's listed as non-toxic, but the lists don't say if that includes cats and dogs.",
    },
  },
  calathea: {
    light: { when: brightIndirect, ...stated(calatheaRhs), note: 'In winter it needs a brighter spot.' },
    warmth: { from: 61, to: 70, ...stated(calatheaRhs) },
    coldest: { f: 61, ...workedOut('The bottom of the range it likes.', calatheaRhs) },
    humidity: { level: 'HUMID', ...stated(calatheaRhs) },
    people: unknown,
    pets: unknown,
  },
  hoya: {
    light: { when: brightIndirect, ...stated(hoyaIowa, hoyaRhs) },
    warmth: { from: 65, to: 80, ...stated(hoyaIowa) },
    coldest: asLowAs(55, hoyaIowa),
    humidity: { level: 'AVERAGE', ...stated(hoyaIowa), note: '40 to 60% is best.' },
    people: { is: 'IRRITANT', ...stated(hoyaRhs) },
    pets: {
      is: 'UNKNOWN',
      note: 'One kind, Hoya carnosa, is listed as safe for cats and dogs. Another source says hoya sap is toxic.',
    },
    differs: [{ ...safeUconn, says: 'Hoya carnosa is safe.' }],
  },
  peperomia: {
    light: { when: brightIndirect, ...stated(peperomiaRhs, nybg('watermelonpeperomia')) },
    warmth: { from: 65, to: 86, ...stated(peperomiaRhs) },
    coldest: asLowAs(55, nybg('watermelonpeperomia')),
    humidity: { level: 'HUMID', ...stated(peperomiaRhs), note: 'If possible.' },
    people: notToxic(safeUconn, poisonousIllinois),
    pets: {
      is: 'UNKNOWN',
      note: 'One kind, baby rubber plant (Peperomia obtusifolia), is listed as non-toxic.',
    },
  },
  succulent: {
    light: {
      when: 'Very bright, but no harsh sun',
      ...stated(succulentIowa, succulentIllinois),
      note: 'At least 6 hours a day.',
    },
    warmth: { from: 55, to: 75, ...stated(succulentIowa) },
    coldest: {
      f: 50,
      ...workedOut('From winter nights of 46 to 50 °F. This is the warm end.', cactiRhs),
    },
    humidity: { level: 'DRY', ...stated(succulentIowa, succulentIllinois) },
    people: { is: 'UNKNOWN', note: 'It depends on the kind. Some succulents are toxic.' },
    pets: { is: 'UNKNOWN', note: 'It depends on the kind. Some succulents are toxic.' },
  },
  'string-of-pearls': {
    light: {
      when: 'Bright, with some direct sun',
      ...stated(pearlsRhs, pearlsWisconsin),
    },
    warmth: { from: 70, to: 80, ...stated(pearlsRhs), note: 'In winter it likes to be cooler, at 55 to 60 °F.' },
    coldest: { f: 55, ...workedOut('The bottom of the winter range it likes.', pearlsRhs, pearlsWisconsin) },
    humidity: dryForSucculents,
    people: harmful(pearlsRhs, pearlsWisconsin),
    pets: harmfulToAnyone(pearlsRhs, pearlsWisconsin),
  },
  'string-of-hearts': {
    light: {
      when: 'Bright, with some direct sun',
      ...workedOut('From doing well in a west or south window.', heartsWisconsin),
    },
    coldest: asLowAs(60, heartsWisconsin),
    humidity: dryForSucculents,
    people: unknown,
    pets: unknown,
    differs: [{ ...heartsRhs, says: 'Its hardiness rating is for lows of 41 to 50 °F (5 to 10 °C).' }],
  },
  'ponytail-palm': {
    light: { when: 'As much sun as possible', ...stated(ponytailWisconsin, ponytailRhs) },
    coldest: fromRating(50, ponytailRhs),
    humidity: dryForSucculents,
    people: unknown,
    pets: unknown,
  },
  'burros-tail': {
    light: { when: 'Bright to full sun', ...stated(burroWisconsin) },
    coldest: asLowAs(40, burroWisconsin),
    humidity: dryForSucculents,
    people: notToxic(safeUconn),
    pets: notToxic(petsMaryland),
  },
  philodendron: {
    light: {
      when: brightIndirect,
      ...stated(philodendronRhs, philodendronIowa),
      note: 'The heartleaf kind copes with very low light.',
    },
    warmth: { from: 65, to: 80, ...stated(philodendronIowa) },
    coldest: asLowAs(59, philodendronRhs),
    humidity: { level: 'AVERAGE', ...stated(philodendronIowa, philodendronRhs), note: 'Humid air is even better.' },
    people: harmful(philodendronIowa, philodendronRhs),
    pets: harmful(philodendronIowa, philodendronRhs),
  },
  'satin-pothos': {
    light: { when: brightIndirect, ...stated(satinRhs) },
    warmth: { from: 65, to: 80, ...asPhilodendron(philodendronIowa) },
    coldest: fromRating(50, satinRhs),
    humidity: { level: 'AVERAGE', ...asPhilodendron(philodendronIowa) },
    people: harmful(satinRhs),
    pets: harmful(satinRhs),
  },
  'monstera-adansonii': {
    light: { when: brightIndirect, ...stated(adansoniiRhs) },
    warmth: { from: 65, to: 80, ...asPhilodendron(philodendronIowa) },
    coldest: fromRating(59, adansoniiRhs),
    humidity: { level: 'HUMID', ...stated(adansoniiRhs) },
    people: harmful(adansoniiRhs),
    pets: harmful(adansoniiRhs),
  },
  'mini-monstera': {
    light: { when: brightIndirect, ...asPhilodendron(philodendronIowa) },
    warmth: { from: 65, to: 80, ...asPhilodendron(philodendronIowa) },
    coldest: {
      f: 59,
      ...estimate('No source covers this plant. This is the same as for philodendron.', philodendronRhs),
    },
    humidity: { level: 'AVERAGE', ...asPhilodendron(philodendronIowa) },
    people: {
      is: 'HARMFUL',
      ...workedOut('The page says philodendrons and their close relatives are poisonous.', philodendronIowa),
    },
    pets: {
      is: 'HARMFUL',
      ...workedOut('The page says philodendrons and their close relatives are poisonous.', philodendronIowa),
    },
  },
  'money-tree': {
    light: { when: brightIndirect, ...stated(nybg('pachira')), note: 'It copes with some shade.' },
    warmth: { from: 65, to: 85, ...stated(nybg('pachira')) },
    coldest: fromRating(59, pachiraRhs),
    humidity: { level: 'HUMID', ...stated(nybg('pachira')), note: 'Around 50%.' },
    people: unknown,
    pets: unknown,
  },
  anthurium: {
    light: { when: brightIndirect, ...stated(anthuriumRhs, nybg('anthurium')) },
    warmth: { from: 65, to: 75, ...stated(nybg('anthurium')) },
    coldest: asLowAs(60, nybg('anthurium')),
    humidity: { level: 'HUMID', ...stated(anthuriumRhs, nybg('anthurium')) },
    people: harmful(anthuriumRhs, nybg('anthurium')),
    pets: harmful(anthuriumRhs),
  },
  'african-milk-tree': {
    light: { when: '6 to 8 hours of direct sun', ...stated(nybg('Africanmilktree')) },
    warmth: { from: 65, to: 90, ...stated(nybg('Africanmilktree')) },
    coldest: {
      f: 55,
      ...workedOut('The temperature it likes to rest at in winter.', nybg('Africanmilktree')),
    },
    humidity: { level: 'DRY', ...stated(nybg('Africanmilktree')) },
    people: { ...harmful(nybg('Africanmilktree'), harmfulRhs), note: 'The sap is dangerous for skin and eyes. Wear gloves to cut it.' },
    pets: {
      is: 'HARMFUL',
      ...workedOut(
        'All its relatives have toxic sap, and one of them is listed as harmful to pets.',
        nybg('Africanmilktree'),
        euphorbiaRhs,
      ),
    },
  },
  'elephant-ear': {
    light: { when: brightIndirect, ...stated(alocasiaRhs) },
    coldest: { ...asLowAs(60, alocasiaRhs), note: 'While it rests in winter, 50 °F (10 °C) is enough.' },
    humidity: { level: 'HUMID', ...stated(alocasiaRhs) },
    people: harmful(alocasiaRhs, harmfulRhs),
    pets: {
      is: 'HARMFUL',
      ...workedOut("From the page for the variety 'Portodora'.", portodoraRhs),
    },
  },
  'fishbone-prayer-plant': {
    light: { when: brightIndirect, ...stated(ctenantheRhs) },
    coldest: fromRating(59, ctenantheRhs),
    humidity: { level: 'HUMID', ...stated(ctenantheRhs) },
    people: unknown,
    pets: unknown,
  },
  'woolly-senecio': {
    light: { when: 'Full sun', ...stated(senecioRhs) },
    coldest: fromRating(50, senecioRhs),
    humidity: dryForSucculents,
    people: harmful(senecioRhs),
    pets: harmfulToAnyone(senecioRhs),
  },
  'clog-plant': {
    light: { when: brightIndirect, ...stated(nematanthusRhs) },
    coldest: fromRating(59, nematanthusRhs),
    people: unknown,
    pets: unknown,
  },
  dendrobium: {
    light: { when: 'Very bright, but no harsh sun', ...stated(nybg('Dendrobium'), dendrobiumRhs) },
    warmth: { from: 70, to: 85, ...stated(nybg('Dendrobium')), note: 'This is for daytime.' },
    coldest: { ...asLowAs(60, nybg('Dendrobium')), note: 'Colder than this, it can drop its leaves.' },
    humidity: { level: 'HUMID', ...stated(nybg('Dendrobium')), note: 'At least 40%, and 50% is better.' },
    people: unknown,
    pets: unknown,
  },
  'desert-cactus': {
    light: { when: 'As much sun as possible', ...stated(nybg('cactiindoors'), cactiRhs) },
    coldest: { ...asLowAs(40, nybg('cactiindoors')), note: 'It likes to rest in a cool room in winter.' },
    humidity: { level: 'DRY', ...stated(nybg('cactiindoors'), cactiRhs) },
    people: unknown,
    pets: unknown,
  },
  'norway-maple': {
    light: { when: 'Full sun to light shade', ...stated(mapleIllinois) },
    coldest: fromZone(4, mapleIllinois),
    people: unknown,
    pets: unknown,
  },
  'sawara-cypress': {
    light: { when: 'Full sun', ...stated(cypressPenn) },
    coldest: fromZone(4, cypressPenn),
    people: unknown,
    pets: unknown,
  },
  hosta: {
    light: { when: 'Partial shade', ...stated(hostaRhs, hostaIllinois), note: 'Yellow kinds like some sun.' },
    coldest: fromZone(3, hostaIllinois),
    people: unknown,
    pets: harmful(springPlantsPenn),
  },
  'common-lilac': {
    light: { when: 'At least 6 hours of direct sun', ...stated(lilacIowa) },
    coldest: fromZone(3, lilacIllinois),
    people: unknown,
    pets: unknown,
  },
  tulip: {
    light: { when: 'Full sun', ...stated(tulipIowa, tulipRhs) },
    coldest: {
      f: 5,
      ...workedOut(
        'From its hardiness rating, for lows of -20 to -15 °C. This is the warm end, and bulbs planted deep are safer.',
        tulipPageRhs,
      ),
    },
    people: { ...harmful(tulipPageRhs, tulipRhs), note: 'Bulbs can irritate skin.' },
    pets: { ...harmful(tulipPageRhs, springPlantsPenn), note: 'The bulbs are the worst part.' },
  },
  'slender-speedwell': {
    light: { when: 'Sun or shade', ...stated(speedwellRhs, speedwellMaryland) },
    coldest: { f: -4, ...stated(speedwellRhs), note: 'Its rating is for colder than -20 °C, without saying how much.' },
    people: unknown,
    pets: unknown,
  },
} satisfies Record<GuideKey, Place>

export const place: Record<GuideKey, Place> = places

/** Who a plant can be harmful to. */
export type SafetyFor = 'people' | 'pets'

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/**
 * Whether one plant is harmful. Without a chosen guide, its species can still name one. "Not toxic" only
 * counts for the plant its source names, and the guide may have been picked by hand for something else.
 */
export function safetyOf(plant: { species: string | null; guide: GuideKey | null }, who: SafetyFor): Safety {
  const { species } = plant
  const named = species ? findGuide(species, null) : null
  const key = plant.guide ?? named
  if (!key) return { is: 'UNKNOWN', note: "It has no care guide in Potluck." }
  const safety = place[key][who]
  if (safety.is !== 'NOT_TOXIC' || !species || named === key) return safety
  return {
    is: 'UNKNOWN',
    note: `${capital(guide[key].name)} is listed as non-toxic, but this one is ${species}.`,
  }
}
