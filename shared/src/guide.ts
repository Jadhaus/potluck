/**
 * Potluck's own care guide, in its own words. See docs/care-guide.md before changing it.
 *
 * Plants keep a guide's key, so never rename or remove a published one.
 */

/** Where a value came from. An estimate is Potluck's own, and always says so. */
export type Basis = 'SOURCE' | 'WORKED_OUT' | 'ESTIMATE'

export interface GuideSource {
  name: string
  url: string
}

export interface GuideFact {
  basis: Basis
  /** What it's based on. An estimate has the sources it was made from. */
  sources: GuideSource[]
  /** How it was worked out, unless a source simply says it. */
  note?: string
}
export type GuideDays = GuideFact & { days: number }
/** Finishes "Ready for water if…", and "Water once…". */
export type GuideDryness = GuideFact & { when: string }

export interface GuideEntry {
  /** As in "Potluck's estimate for golden pothos". */
  name: string
  /** Every name that means this and nothing else, in lower case. Matched whole. */
  names: string[]
  /** Any species in these is covered too. */
  genera?: string[]
  /** What it doesn't cover. */
  limits?: string
  dryness: GuideDryness
  /** Missing when no source says anything different for winter. */
  winterDryness?: GuideDryness
  water: GuideDays
  winterWater: GuideDays
  fertilizer: GuideDays
  /** `days` is null when it pauses. */
  winterFertilizer: GuideFact & { days: number | null }
  /** How much of the label's amount. Missing when the source doesn't say. */
  strength?: GuideFact & { amount: string }
  /** What other sources say instead. */
  differs: (GuideSource & { says: string })[]
}

/** The day every link below was last read. */
export const guideChecked = '2026-12-27'

const from = (name: string, url: string): GuideSource => ({ name, url })
const nybg = (page: string) => from('New York Botanical Garden', `https://libguides.nybg.org/${page}`)
const wisconsin = (page: string) =>
  from('University of Wisconsin', `https://hort.extension.wisc.edu/articles/${page}/`)
const iowa = (page: string) =>
  from('Iowa State University', `https://yardandgarden.extension.iastate.edu/${page}`)
const illinois = (page: string) =>
  from('University of Illinois', `https://extension.illinois.edu/${page}`)
const pennState = (page: string) =>
  from('Penn State University', `https://extension.psu.edu/${page}`)
const rhs = (page: string) =>
  from('Royal Horticultural Society', `https://www.rhs.org.uk/plants/${page}`)
const uconnOrchid = from(
  'University of Connecticut',
  'https://homegarden.cahnr.uconn.edu/factsheets/orchid-care-and-repotting',
)
const uconnMonstera = from(
  'University of Connecticut',
  'https://homegarden.cahnr.uconn.edu/factsheets/monstera-deliciosa',
)
const marylandOrchid = from('University of Maryland', 'https://extension.umd.edu/node/1019')
const coloradoSpider = from(
  'Colorado State University',
  'https://planttalk.colostate.edu/topics/houseplants/1328-spider-plant',
)
const purdueFern = from(
  'Purdue University',
  'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-141-w.html',
)

const pothosWisconsin = wisconsin('pothos-epipremmum-aureum')
const pothosPenn = pennState('pothos-as-a-houseplant')
const monsteraPenn = pennState('monstera-as-a-houseplant')
const spiderWisconsin = wisconsin('spider-plant-chlorophytum-comosum')
const snakePenn = pennState('programs/master-gardener/counties/allegheny/news/snake-plants')
const snakeRhs = rhs('sansevieria/how-to-grow-sansevieria')
const snakeIllinois = illinois('houseplants/mother-law-tongue')
const zzIowa = iowa('faq/i-recently-purchased-zz-plant-how-do-i-care-it')
const fernWisconsin = wisconsin('boston-fern-nephrolepis-exaltata-bostoniensis')
const orchidRhs = rhs('phalaenopsis/growing-guide')
const fiddlePenn = pennState(
  'programs/master-gardener/counties/adams/news/fiddle-leaf-fig-ficus-lyrata',
)
const figsRhs = {
  ...rhs('ornamental-figs/growing-guide'),
  name: 'Royal Horticultural Society (figs)',
}
const rubberRhs = {
  ...rhs('95720/ficus-elastica/details'),
  name: 'Royal Horticultural Society (rubber plant)',
}
const calatheaRhs = rhs('calathea/how-to-grow-calatheas')
const hoyaIowa = iowa('how-to/all-about-hoyas')
const hoyaRhs = rhs('hoya/how-to-grow')
const peperomiaRhs = rhs('peperomia/how-to-grow-peperomia')
const succulentIowa = iowa('how-to/growing-succulents-indoors')
const succulentIllinois = illinois('blogs/good-growing/2017-12-13-stepping-world-succulents')

const stated = (...sources: GuideSource[]) => ({ basis: 'SOURCE' as const, sources })
const workedOut = (note: string, ...sources: GuideSource[]) => ({
  basis: 'WORKED_OUT' as const,
  note,
  sources,
})
const estimate = (note: string, ...sources: GuideSource[]) => ({
  basis: 'ESTIMATE' as const,
  note,
  sources,
})
const fromDryness = (...sources: GuideSource[]) =>
  estimate(
    'No source gives days. This is from how dry the soil should get, for a medium pot in bright, indirect light.',
    ...sources,
  )
const lessInWinter = (...sources: GuideSource[]) =>
  estimate('Sources say to water less in winter, but not how much less.', ...sources)

const entries = {
  'golden-pothos': {
    name: 'golden pothos',
    names: ['golden pothos', 'pothos', 'epipremnum aureum', 'scindapsus aureus', "devil's ivy"],
    limits: 'Not for silver pothos, which is a different plant.',
    dryness: { when: 'the soil is dry on top', ...stated(pothosWisconsin, nybg('pothos')) },
    winterDryness: { when: 'the soil is nearly dry', ...stated(nybg('pothos')) },
    water: { days: 10, ...fromDryness(pothosWisconsin, nybg('pothos')) },
    winterWater: { days: 14, ...lessInWinter(nybg('pothos')) },
    fertilizer: { days: 60, ...stated(pothosWisconsin) },
    winterFertilizer: { days: null, ...stated(pothosWisconsin, nybg('pothos')) },
    differs: [
      { ...nybg('pothos'), says: 'Fertilize every 2 weeks at half strength, March to September.' },
      { ...pothosPenn, says: 'Fertilize every 2 weeks, and monthly in winter.' },
    ],
  },
  monstera: {
    name: 'monstera',
    names: ['monstera', 'monstera deliciosa', 'swiss cheese plant'],
    limits: 'Written for Monstera deliciosa, the one with large split leaves.',
    dryness: { when: 'the top 2 inches are dry', ...stated(uconnMonstera, monsteraPenn) },
    water: { days: 10, ...fromDryness(uconnMonstera, monsteraPenn) },
    winterWater: { days: 14, ...lessInWinter(nybg('monstera')) },
    fertilizer: { days: 28, ...stated(nybg('monstera')) },
    winterFertilizer: { days: null, ...stated(nybg('monstera')) },
    strength: { amount: 'half', ...stated(nybg('monstera')) },
    differs: [{ ...monsteraPenn, says: 'Fertilize every 2 weeks, and monthly in winter.' }],
  },
  'spider-plant': {
    name: 'spider plant',
    names: ['spider plant', 'chlorophytum comosum'],
    dryness: { when: 'the soil is slightly dry', ...stated(spiderWisconsin, nybg('spiderplant')) },
    winterDryness: { when: 'the top half inch is dry', ...stated(nybg('spiderplant')) },
    water: { days: 7, ...fromDryness(spiderWisconsin, nybg('spiderplant')) },
    winterWater: { days: 10, ...lessInWinter(nybg('spiderplant'), coloradoSpider) },
    fertilizer: { days: 120, ...stated(spiderWisconsin) },
    winterFertilizer: { days: null, ...stated(coloradoSpider) },
    differs: [
      { ...nybg('spiderplant'), says: 'Fertilize monthly at half strength.' },
      { ...coloradoSpider, says: 'Fertilize monthly while it grows.' },
      {
        ...rhs('spider-plants/growing-guide'),
        says: 'If it needs a boost, fertilize every other month, April to September.',
      },
    ],
  },
  'snake-plant': {
    name: 'snake plant',
    names: [
      'snake plant',
      'dracaena trifasciata',
      'sansevieria trifasciata',
      'sansevieria',
      "mother-in-law's tongue",
    ],
    dryness: { when: 'the soil is completely dry', ...stated(snakeIllinois) },
    water: {
      days: 21,
      ...workedOut('From general advice for succulents: every 2 to 3 weeks.', succulentIowa),
    },
    winterWater: { days: 30, ...lessInWinter(snakeIllinois, snakeRhs) },
    fertilizer: { days: 30, ...stated(nybg('snakeplant'), snakePenn, snakeRhs) },
    winterFertilizer: { days: null, ...stated(nybg('snakeplant'), snakePenn) },
    strength: { amount: 'half', ...stated(nybg('snakeplant'), snakePenn) },
    differs: [
      {
        ...nybg('snakeplant'),
        says: 'In winter, water only enough to stop the leaves puckering, and at most every 2 weeks.',
      },
    ],
  },
  'zz-plant': {
    name: 'ZZ plant',
    names: ['zz plant', 'zz', 'zamioculcas zamiifolia', 'zamioculcas'],
    dryness: { when: 'the soil is completely dry', ...stated(nybg('zzplant')) },
    water: { days: 14, ...stated(zzIowa) },
    winterWater: { days: 30, ...stated(nybg('zzplant')) },
    fertilizer: {
      days: 90,
      ...workedOut('From twice in a growing season.', nybg('zzplant')),
    },
    winterFertilizer: { days: null, ...stated(nybg('zzplant')) },
    differs: [
      { ...zzIowa, says: 'Fertilize once or twice a month in spring and summer, diluted.' },
    ],
  },
  'boston-fern': {
    name: 'Boston fern',
    names: ['boston fern', 'nephrolepis exaltata'],
    dryness: { when: 'the soil is slightly dry on top', ...stated(purdueFern) },
    water: { days: 4, ...fromDryness(purdueFern) },
    winterWater: { days: 7, ...lessInWinter(rhs('304352/nephrolepis-boston/details')) },
    fertilizer: { days: 42, ...stated(fernWisconsin) },
    winterFertilizer: { days: 60, ...stated(purdueFern) },
    strength: {
      amount: 'half',
      ...stated(fernWisconsin, rhs('304352/nephrolepis-boston/details')),
    },
    differs: [
      { ...purdueFern, says: 'Fertilize monthly, April to September.' },
      {
        ...rhs('304352/nephrolepis-boston/details'),
        says: 'Fertilize monthly while it grows, at half strength.',
      },
    ],
  },
  'moth-orchid': {
    name: 'moth orchid',
    names: ['moth orchid', 'phalaenopsis', 'phalaenopsis orchid'],
    genera: ['phalaenopsis'],
    limits: 'For one potted in bark. Moss stays wet for longer.',
    dryness: {
      when: 'the bark is dry an inch down',
      ...workedOut(
        'From checking an inch down with a finger, and never letting it dry out completely.',
        nybg('phalaenopsis'),
        uconnOrchid,
      ),
    },
    water: { days: 7, ...stated(orchidRhs, uconnOrchid) },
    winterWater: { days: 10, ...lessInWinter(orchidRhs) },
    fertilizer: {
      days: 28,
      ...workedOut('From every third or fourth watering.', marylandOrchid),
    },
    winterFertilizer: { days: null, ...stated(marylandOrchid) },
    differs: [
      { ...uconnOrchid, says: 'Fertilize every 2 weeks, and at half strength in winter.' },
      {
        ...nybg('phalaenopsis'),
        says: 'Fertilize all year at a quarter strength, every time or every other time you water.',
      },
      {
        ...orchidRhs,
        says: 'Fertilize lightly but regularly while it grows, and little or not at all in winter.',
      },
    ],
  },
  'fiddle-leaf-fig': {
    name: 'fiddle-leaf fig',
    names: ['fiddle-leaf fig', 'ficus lyrata'],
    dryness: { when: 'the top 2 inches are dry', ...stated(nybg('fiddleleaffig')) },
    water: { days: 10, ...fromDryness(nybg('fiddleleaffig')) },
    winterWater: { days: 14, ...lessInWinter(nybg('fiddleleaffig')) },
    fertilizer: { days: 14, ...stated(nybg('fiddleleaffig')) },
    winterFertilizer: { days: null, ...stated(nybg('fiddleleaffig')) },
    strength: { amount: 'half', ...stated(nybg('fiddleleaffig')) },
    differs: [
      {
        ...fiddlePenn,
        says: "It doesn't rest in winter. The author uses a very weak fertilizer at every watering.",
      },
    ],
  },
  'rubber-plant': {
    name: 'rubber plant',
    names: ['rubber plant', 'rubber tree', 'ficus elastica'],
    dryness: { when: 'the soil is slightly dry', ...stated(figsRhs) },
    winterDryness: { when: 'the soil is barely moist', ...stated(figsRhs) },
    water: { days: 7, ...fromDryness(figsRhs) },
    winterWater: { days: 10, ...lessInWinter(rubberRhs, figsRhs) },
    fertilizer: { days: 30, ...stated(rubberRhs) },
    winterFertilizer: { days: null, ...stated(rubberRhs) },
    differs: [],
  },
  'prayer-plant': {
    name: 'prayer plant',
    names: ['prayer plant', 'maranta', 'maranta leuconeura'],
    dryness: {
      when: 'the soil is starting to dry on top',
      ...workedOut('From keeping it thoroughly moist while it grows.', nybg('prayerplant')),
    },
    winterDryness: { when: 'the top inch is dry', ...stated(nybg('prayerplant')) },
    water: { days: 5, ...fromDryness(nybg('prayerplant')) },
    winterWater: { days: 8, ...lessInWinter(nybg('prayerplant')) },
    fertilizer: {
      days: 30,
      ...estimate(
        'Less often than its source, because too much does more harm. The same as for calathea.',
        nybg('prayerplant'),
        calatheaRhs,
      ),
    },
    winterFertilizer: { days: null, ...stated(nybg('prayerplant')) },
    differs: [{ ...nybg('prayerplant'), says: 'Fertilize every 2 weeks, March to September.' }],
  },
  calathea: {
    name: 'calathea',
    names: ['calathea', 'goeppertia'],
    genera: ['calathea', 'goeppertia'],
    dryness: {
      when: 'the soil is starting to dry on top',
      ...workedOut('From keeping it evenly moist in spring and summer.', calatheaRhs),
    },
    winterDryness: { when: 'the soil is dry on top', ...stated(calatheaRhs) },
    water: { days: 5, ...fromDryness(calatheaRhs) },
    winterWater: { days: 8, ...lessInWinter(calatheaRhs) },
    fertilizer: { days: 30, ...stated(calatheaRhs) },
    winterFertilizer: { days: null, ...stated(calatheaRhs) },
    differs: [],
  },
  hoya: {
    name: 'hoya',
    names: ['hoya', 'wax plant'],
    genera: ['hoya'],
    dryness: { when: 'the soil is almost completely dry', ...stated(hoyaIowa) },
    water: { days: 14, ...fromDryness(hoyaIowa) },
    winterWater: { days: 21, ...lessInWinter(hoyaIowa, hoyaRhs) },
    fertilizer: {
      days: 28,
      ...estimate("Every other watering, counted with Potluck's own watering days.", hoyaIowa),
    },
    winterFertilizer: { days: null, ...stated(hoyaIowa) },
    strength: { amount: 'half', ...stated(hoyaIowa) },
    differs: [{ ...hoyaRhs, says: 'Fertilize every 2 weeks, and monthly in autumn and winter.' }],
  },
  peperomia: {
    name: 'peperomia',
    names: ['peperomia'],
    genera: ['peperomia'],
    dryness: { when: 'the soil is nearly dry', ...stated(nybg('watermelonpeperomia')) },
    water: { days: 10, ...fromDryness(nybg('watermelonpeperomia'), peperomiaRhs) },
    winterWater: { days: 14, ...lessInWinter(nybg('watermelonpeperomia'), peperomiaRhs) },
    fertilizer: { days: 28, ...stated(nybg('watermelonpeperomia')) },
    winterFertilizer: { days: null, ...stated(nybg('watermelonpeperomia')) },
    strength: { amount: 'half', ...stated(nybg('watermelonpeperomia')) },
    differs: [
      { ...peperomiaRhs, says: 'Fertilize every 2 weeks at half strength, April to October.' },
    ],
  },
  succulent: {
    name: 'most succulents',
    // Too broad to match by itself, so it's only ever picked.
    names: [],
    limits: 'Not for Christmas, Thanksgiving or Easter cactus.',
    dryness: { when: 'the soil is completely dry', ...stated(succulentIowa, succulentIllinois) },
    water: { days: 21, ...stated(succulentIowa) },
    winterWater: { days: 28, ...workedOut('From once every few weeks.', succulentIllinois) },
    fertilizer: {
      days: 84,
      ...workedOut('From every third or fourth watering.', succulentIowa),
    },
    winterFertilizer: { days: null, ...stated(succulentIowa, succulentIllinois) },
    strength: { amount: 'half', ...stated(succulentIowa, succulentIllinois) },
    differs: [
      { ...succulentIllinois, says: 'Fertilize up to once a month in spring and summer.' },
    ],
  },
} satisfies Record<string, GuideEntry>

export type GuideKey = keyof typeof entries
export const guide: Record<GuideKey, GuideEntry> = entries
export const guideKeys = Object.keys(entries) as [GuideKey, ...GuideKey[]]

export const isGuideKey = (key: string | null): key is GuideKey =>
  key !== null && Object.hasOwn(guide, key)

const plain = (name: string) =>
  name
    .toLowerCase()
    .replace(/[‘’`]/g, "'")
    // A variety is cared for like the rest of its species.
    .replace(/\s'[^']+'$/, '')
    .replace(/[-\s]+/g, ' ')
    .trim()

const byName = new Map(guideKeys.flatMap((key) => guide[key].names.map((name) => [plain(name), key])))
const byGenus = new Map(guideKeys.flatMap((key) => (guide[key].genera ?? []).map((genus) => [genus, key])))

/** The guide for a plant's name, if the whole name is one it knows. Never a guess from part of it. */
export function findGuide(species: string | null, nickname: string | null): GuideKey | null {
  const name = plain(species ?? nickname ?? '')
  const genus = species ? byGenus.get(name.split(' ')[0] ?? '') : undefined
  return byName.get(name) ?? genus ?? null
}
