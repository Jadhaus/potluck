/**
 * Potluck's own care guide, in its own words. See docs/care-guide.md before changing it.
 *
 * Plants keep a guide's key, so never rename or remove a published one.
 */
import type { SoilMix } from './fit.js'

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
  /** The soil its watering days are for. Regular potting mix when missing. */
  mix?: SoilMix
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

const pearlsWisconsin = wisconsin('string-of-pearls-senecio-rowleyanus')
const heartsWisconsin = wisconsin('string-of-hearts-ceropegia-woodii')
const heartsRhs = rhs('74288/ceropegia-linearis-subsp-woodii/details')
const ponytailWisconsin = wisconsin('ponytail-palm-beaucarnea-recurvata')
const burroWisconsin = wisconsin('burros-tail-sedum-morganianum')
const burroRhs = rhs('16969/sedum-morganianum/details')
const cactiRhs = rhs('types/cacti-succulents/houseplants/growing-guide')
const philodendronIowa = iowa('how-to/growing-philodendrons-home')
const philodendronRhs = rhs('philodendron/growing-guide')
const satinUconn = from(
  'University of Connecticut',
  'https://homegarden.cahnr.uconn.edu/2026/06/21/scindapsus/',
)
const satinRhs = rhs('119870/scindapsus-pictus-argyraeus/details')
const adansoniiRhs = rhs('11191/monstera-adansonii/details')
const anthuriumRhs = rhs('anthuriums/how-to-grow-anthuriums')
const alocasiaRhs = rhs('alocasia/growing-guide')
const portodoraRhs = {
  ...rhs('193061/alocasia-portodora/details'),
  name: "Royal Horticultural Society ('Portodora')",
}
const ctenantheRhs = rhs('5026/ctenanthe-burle-marxii/details')
const senecioRhs = rhs('353579/caputia-tomentosa/details')
const houseplantsRhs = rhs('types/houseplants/growing-guide')
const dendrobiumRhs = rhs('dendrobium/how-to-grow-dendrobium')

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
/** Iowa State's philodendron page says its close relatives do well in the same conditions. */
const likePhilodendron = workedOut(
  'From advice for philodendrons. The page says this close relative does well in the same conditions.',
  philodendronIowa,
)
const everyTwoOrThreeWeeks = workedOut(
  'From general advice for succulents: every 2 to 3 weeks.',
  succulentIowa,
)
const philodendronWinter = estimate(
  'The source says to water less in winter, but not how much less. It was written for modern philodendron varieties.',
  nybg('philodendron'),
)
const lessInWinter = (...sources: GuideSource[]) =>
  estimate('Sources say to water less in winter, but not how much less.', ...sources)

const entries = {
  'golden-pothos': {
    name: 'golden pothos',
    names: ['golden pothos', 'pothos', 'epipremnum aureum', 'scindapsus aureus', "devil's ivy"],
    limits: 'Not for satin or silver pothos, which has its own guide.',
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
    limits: 'Written for Monstera deliciosa, the one with large split leaves. Monstera adansonii has its own guide.',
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
    mix: 'GRITTY',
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
    mix: 'BARK',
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
    mix: 'GRITTY',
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
  'string-of-pearls': {
    name: 'string of pearls',
    mix: 'GRITTY',
    names: ['string of pearls', 'curio rowleyanus', 'senecio rowleyanus'],
    dryness: { when: 'the soil is completely dry', ...stated(pearlsWisconsin) },
    water: { days: 21, ...everyTwoOrThreeWeeks },
    winterWater: {
      days: 28,
      ...workedOut(
        'From general advice for succulents: once every few weeks.',
        succulentIllinois,
      ),
    },
    fertilizer: {
      // About a year, because winter days don't count. It can't ask for spring, so the note does.
      days: 215,
      ...workedOut(
        "From once a year, not counting winter days. Do the first one in spring, and later dates stay near it. Skip it in a year you repot.",
        pearlsWisconsin,
      ),
    },
    winterFertilizer: {
      days: null,
      ...workedOut('From general advice for succulents.', succulentIowa, succulentIllinois),
    },
    strength: {
      amount: 'half',
      ...workedOut('From general advice for succulents.', succulentIowa, succulentIllinois),
    },
    differs: [
      {
        ...cactiRhs,
        says: 'For cacti and succulents in general, fertilize monthly, April to September.',
      },
    ],
  },
  'string-of-hearts': {
    name: 'string of hearts',
    mix: 'GRITTY',
    names: [
      'string of hearts',
      'hearts on a string',
      'ceropegia woodii',
      'ceropegia linearis subsp. woodii',
    ],
    dryness: { when: 'the soil is dry', ...stated(heartsWisconsin) },
    water: { days: 14, ...fromDryness(heartsWisconsin) },
    winterWater: { days: 28, ...lessInWinter(heartsWisconsin) },
    fertilizer: {
      days: 90,
      ...workedOut('From two or three times in a growing season.', heartsRhs),
    },
    winterFertilizer: { days: null, ...stated(heartsWisconsin) },
    strength: { amount: 'half', ...stated(heartsWisconsin) },
    differs: [
      { ...heartsWisconsin, says: 'Fertilize up to once a month while it grows.' },
      { ...heartsRhs, says: "Keep it dry when it isn't growing." },
    ],
  },
  'ponytail-palm': {
    name: 'ponytail palm',
    mix: 'GRITTY',
    names: ['ponytail palm', 'pony tail palm', 'beaucarnea recurvata'],
    dryness: { when: 'the soil is dry', ...stated(ponytailWisconsin) },
    water: { days: 21, ...everyTwoOrThreeWeeks },
    winterWater: { days: 42, ...lessInWinter(ponytailWisconsin) },
    fertilizer: {
      days: 180,
      ...workedOut('From once or twice in a growing season.', ponytailWisconsin),
    },
    winterFertilizer: { days: null, ...stated(ponytailWisconsin) },
    differs: [],
  },
  'burros-tail': {
    name: "burro's tail",
    mix: 'GRITTY',
    names: [
      "burro's tail",
      'burros tail',
      'donkey tail',
      "donkey's tail",
      'sedum morganianum',
      'sedum burrito',
    ],
    dryness: { when: 'the soil is nearly dry', ...stated(burroWisconsin) },
    water: { days: 21, ...everyTwoOrThreeWeeks },
    winterWater: {
      days: 30,
      ...workedOut('From often needing water no more than once a month indoors.', burroWisconsin),
    },
    fertilizer: {
      days: 180,
      ...workedOut('From once or twice in a growing season.', burroWisconsin),
    },
    winterFertilizer: { days: null, ...stated(burroWisconsin) },
    strength: { amount: 'half', ...stated(burroRhs) },
    differs: [{ ...burroRhs, says: 'Fertilize monthly while it grows, at half strength.' }],
  },
  philodendron: {
    name: 'philodendron',
    names: ['philodendron', 'heartleaf philodendron', 'heart leaf philodendron'],
    genera: ['philodendron'],
    dryness: { when: 'the soil is dry on top', ...stated(philodendronIowa, philodendronRhs) },
    water: { days: 10, ...fromDryness(philodendronIowa, philodendronRhs) },
    winterWater: { days: 14, ...philodendronWinter },
    fertilizer: {
      days: 30,
      ...workedOut('From once or twice a month in spring and summer.', philodendronIowa),
    },
    winterFertilizer: { days: null, ...stated(philodendronIowa) },
    strength: {
      amount: 'half',
      ...estimate('The source says to fertilize lightly, but not how lightly.', philodendronIowa),
    },
    differs: [
      {
        ...nybg('philodendron'),
        says: 'For modern varieties, fertilize every 2 to 4 weeks at half strength, and every other month in autumn and winter.',
      },
    ],
  },
  'satin-pothos': {
    name: 'satin pothos',
    names: ['satin pothos', 'silver pothos', 'scindapsus pictus'],
    dryness: { when: 'the top inch is dry', ...stated(satinUconn) },
    water: { days: 10, ...fromDryness(satinUconn) },
    winterWater: { days: 14, ...lessInWinter(satinRhs) },
    fertilizer: { days: 30, ...stated(satinRhs) },
    winterFertilizer: { days: null, ...stated(satinRhs) },
    differs: [
      {
        ...philodendronIowa,
        says: 'For philodendrons and close relatives like this, fertilize lightly once or twice a month in spring and summer.',
      },
    ],
  },
  'monstera-adansonii': {
    name: 'Monstera adansonii',
    names: [
      'monstera adansonii',
      'monkey mask',
      'monkey mask monstera',
      'monstera monkey mask',
      'swiss cheese vine',
    ],
    dryness: { when: 'the soil is dry on top', ...likePhilodendron },
    water: { days: 10, ...fromDryness(philodendronIowa) },
    winterWater: { days: 14, ...lessInWinter(adansoniiRhs) },
    fertilizer: { days: 30, ...stated(adansoniiRhs) },
    winterFertilizer: { days: null, ...stated(adansoniiRhs) },
    differs: [
      {
        ...philodendronIowa,
        says: 'For philodendrons and close relatives like this, fertilize lightly once or twice a month in spring and summer.',
      },
    ],
  },
  'mini-monstera': {
    name: 'mini monstera',
    names: ['mini monstera', 'rhaphidophora tetrasperma'],
    limits: 'For Rhaphidophora tetrasperma, not a young monstera.',
    dryness: { when: 'the soil is dry on top', ...likePhilodendron },
    water: { days: 10, ...fromDryness(philodendronIowa) },
    winterWater: {
      days: 14,
      ...estimate(
        'No source covers this plant in winter. This is the same as for philodendron, from a page about its modern varieties.',
        nybg('philodendron'),
      ),
    },
    fertilizer: {
      days: 30,
      ...workedOut(
        'From once or twice a month in spring and summer, for philodendrons and close relatives like this.',
        philodendronIowa,
      ),
    },
    winterFertilizer: { days: null, ...likePhilodendron },
    differs: [],
  },
  'money-tree': {
    name: 'money tree',
    // Not "money tree", because jade plant is called that too.
    names: ['pachira', 'pachira aquatica', 'guiana chestnut', 'malabar chestnut'],
    limits: 'For Pachira aquatica. Jade plant is sometimes called money tree too.',
    dryness: { when: 'the soil is nearly dry', ...stated(nybg('pachira')) },
    water: { days: 10, ...fromDryness(nybg('pachira')) },
    winterWater: {
      days: 14,
      ...estimate(
        'This expects the soil to dry more slowly. The source says it can also dry faster in heated rooms, so check it first.',
        nybg('pachira'),
      ),
    },
    fertilizer: { days: 14, ...stated(nybg('pachira')) },
    winterFertilizer: { days: null, ...stated(nybg('pachira')) },
    strength: { amount: 'half', ...stated(nybg('pachira')) },
    differs: [],
  },
  anthurium: {
    name: 'anthurium',
    names: [
      'anthurium',
      'flamingo flower',
      'flamingo lily',
      'anthurium andraeanum',
      'anthurium scherzerianum',
    ],
    limits: 'For the ones grown for their flowers, not their leaves.',
    dryness: {
      when: 'the soil is starting to dry on top',
      ...workedOut('From keeping it lightly damp while it grows.', nybg('anthurium')),
    },
    winterDryness: { when: 'the top half inch is dry', ...stated(nybg('anthurium')) },
    water: { days: 7, ...fromDryness(nybg('anthurium')) },
    winterWater: { days: 10, ...lessInWinter(nybg('anthurium')) },
    fertilizer: { days: 30, ...stated(nybg('anthurium')) },
    winterFertilizer: { days: 56, ...stated(nybg('anthurium')) },
    strength: {
      amount: 'half',
      ...estimate('The source says to dilute it, but not by how much.', nybg('anthurium')),
    },
    differs: [
      {
        ...anthuriumRhs,
        says: 'Water once the soil is nearly dry 2 inches down. Fertilize April to October.',
      },
    ],
  },
  'african-milk-tree': {
    name: 'African milk tree',
    mix: 'GRITTY',
    names: ['african milk tree', 'euphorbia trigona'],
    dryness: { when: 'the soil is nearly dry', ...stated(nybg('Africanmilktree')) },
    winterDryness: {
      when: 'the stems are about to wrinkle',
      ...workedOut(
        'From watering only as often as it takes to stop them wrinkling.',
        nybg('Africanmilktree'),
      ),
    },
    water: { days: 14, ...fromDryness(nybg('Africanmilktree')) },
    winterWater: { days: 30, ...lessInWinter(nybg('Africanmilktree')) },
    fertilizer: {
      days: 60,
      ...workedOut('From three or four times in a growing season.', nybg('Africanmilktree')),
    },
    winterFertilizer: { days: null, ...stated(nybg('Africanmilktree')) },
    strength: { amount: 'half', ...stated(nybg('Africanmilktree')) },
    differs: [],
  },
  'elephant-ear': {
    name: 'elephant ear',
    // Not "elephant ear", because colocasia is called that too.
    names: ['alocasia'],
    genera: ['alocasia'],
    limits: 'For alocasia. Colocasia is called elephant ear too.',
    dryness: { when: 'the top 2 inches are dry', ...stated(alocasiaRhs) },
    winterDryness: {
      when: 'the soil is nearly dry',
      ...estimate(
        'The source says to water as little as you can in winter, but not how dry to let it get.',
        alocasiaRhs,
      ),
    },
    water: { days: 10, ...fromDryness(alocasiaRhs) },
    winterWater: { days: 21, ...lessInWinter(alocasiaRhs) },
    fertilizer: {
      days: 21,
      ...workedOut(
        "From every 2 to 3 weeks, for the variety 'Portodora'.",
        portodoraRhs,
      ),
    },
    winterFertilizer: { days: null, ...stated(alocasiaRhs) },
    differs: [
      { ...illinois('plants/alocasia'), says: 'Fertilize every 2 weeks.' },
      { ...alocasiaRhs, says: "Fertilize as often as the label says, April to October." },
    ],
  },
  'fishbone-prayer-plant': {
    name: 'fishbone prayer plant',
    names: ['fishbone prayer plant', 'ctenanthe burle-marxii'],
    dryness: {
      when: 'the soil is starting to dry on top',
      ...workedOut('From watering freely in spring and summer.', ctenantheRhs),
    },
    water: { days: 5, ...fromDryness(ctenantheRhs) },
    winterWater: {
      days: 8,
      ...estimate(
        'The source says to keep the soil moist in winter too. This expects it to dry more slowly.',
        ctenantheRhs,
      ),
    },
    fertilizer: { days: 30, ...stated(ctenantheRhs) },
    winterFertilizer: { days: null, ...stated(ctenantheRhs) },
    differs: [],
  },
  'woolly-senecio': {
    name: 'woolly senecio',
    mix: 'GRITTY',
    names: [
      'woolly senecio',
      'cocoon plant',
      'matted caputia',
      'caputia tomentosa',
      'senecio haworthii',
    ],
    dryness: {
      when: 'the soil is completely dry',
      ...workedOut('From general advice for succulents.', succulentIowa, succulentIllinois),
    },
    water: { days: 21, ...everyTwoOrThreeWeeks },
    winterWater: {
      days: 28,
      ...workedOut(
        'From general advice for succulents: once every few weeks.',
        succulentIllinois,
      ),
    },
    fertilizer: {
      days: 84,
      ...workedOut('From every third or fourth watering, for succulents.', succulentIowa),
    },
    winterFertilizer: {
      days: null,
      ...workedOut('From general advice for succulents.', succulentIowa, succulentIllinois),
    },
    strength: {
      amount: 'half',
      ...workedOut('From general advice for succulents.', succulentIowa, succulentIllinois),
    },
    differs: [
      {
        ...senecioRhs,
        says: 'Water moderately while it grows. In winter, water less but keep the soil barely moist.',
      },
    ],
  },
  'clog-plant': {
    name: 'goldfish plant',
    // Not "goldfish plant", because columnea is called that too.
    names: ['clog plant', 'nematanthus gregarius'],
    limits: 'For Nematanthus gregarius, also called clog plant. Columnea is called goldfish plant too.',
    dryness: {
      when: 'the soil is dry on top',
      ...workedOut('From general advice for houseplants.', houseplantsRhs),
    },
    water: { days: 10, ...fromDryness(houseplantsRhs) },
    winterWater: {
      days: 14,
      ...estimate(
        'This expects the soil to dry more slowly. The source says it can also dry faster in heated rooms, so check it first.',
        houseplantsRhs,
      ),
    },
    fertilizer: {
      days: 30,
      ...workedOut(
        'From once or twice a month while it grows, for houseplants in general.',
        houseplantsRhs,
      ),
    },
    winterFertilizer: {
      days: null,
      ...estimate(
        'The source says once a month at most in winter, for houseplants in general. None is gentler.',
        houseplantsRhs,
      ),
    },
    differs: [
      {
        ...houseplantsRhs,
        says: 'For houseplants in general, you can fertilize at a quarter strength every time you water instead.',
      },
    ],
  },
  dendrobium: {
    name: 'evergreen dendrobium',
    mix: 'BARK',
    // Not "dendrobium", because the kinds that drop their leaves need a dry winter.
    names: [
      'evergreen dendrobium',
      'hard cane dendrobium',
      'dendrobium phalaenopsis',
      'dendrobium bigibbum',
    ],
    limits:
      'For the kinds that keep their leaves in winter, potted in bark. Not for Dendrobium nobile or others that drop theirs.',
    dryness: { when: 'the bark has dried out a little', ...stated(dendrobiumRhs) },
    water: {
      days: 5,
      ...estimate(
        'Sources say to water when it needs it, up to several times a week in the hottest months.',
        nybg('Dendrobium'),
        dendrobiumRhs,
      ),
    },
    winterWater: { days: 11, ...stated(dendrobiumRhs) },
    fertilizer: {
      days: 10,
      ...workedOut('From every other watering.', nybg('Dendrobium')),
    },
    winterFertilizer: {
      days: 22,
      ...workedOut(
        'From every other watering. The source says to do it less often in winter.',
        nybg('Dendrobium'),
      ),
    },
    strength: { amount: 'half', ...stated(nybg('Dendrobium')) },
    differs: [
      {
        ...dendrobiumRhs,
        says: "Fertilize three out of every four times you water. In winter, only while it's growing or flowering.",
      },
    ],
  },
  'desert-cactus': {
    name: 'desert cactus',
    mix: 'GRITTY',
    // Which cacti count is for the person to say, so it's nearly always picked.
    names: ['desert cactus'],
    limits: 'General advice for cacti. Not for Christmas, Thanksgiving or Easter cactus.',
    dryness: { when: 'the top inch is dry', ...stated(nybg('cactiindoors')) },
    winterDryness: {
      when: 'the stem is about to shrivel',
      ...workedOut(
        'From watering only enough to stop it shriveling.',
        nybg('cactiindoors'),
        cactiRhs,
      ),
    },
    water: { days: 21, ...everyTwoOrThreeWeeks },
    winterWater: { days: 42, ...lessInWinter(nybg('cactiindoors'), cactiRhs) },
    fertilizer: {
      days: 84,
      ...workedOut('From every third or fourth watering, for succulents.', succulentIowa),
    },
    winterFertilizer: { days: null, ...stated(nybg('cactiindoors')) },
    strength: {
      amount: 'half',
      ...workedOut('From general advice for succulents.', succulentIowa, succulentIllinois),
    },
    differs: [
      {
        ...nybg('cactiindoors'),
        says: 'Fertilize about every 2 weeks while it grows. Water as often as weekly in a hot, dry home.',
      },
      { ...cactiRhs, says: 'Fertilize monthly, April to September.' },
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
    .replace(/[-\s]+/g, ' ')
    .trim()

const variety = /\s'([^']+)'$/

const byName = new Map(guideKeys.flatMap((key) => guide[key].names.map((name) => [plain(name), key])))
const byGenus = new Map(guideKeys.flatMap((key) => (guide[key].genera ?? []).map((genus) => [genus, key])))

/** The guide for a plant's name, if the whole name is one it knows. Never a guess from part of it. */
export function findGuide(species: string | null, nickname: string | null): GuideKey | null {
  const whole = plain(species ?? nickname ?? '')
  // A few varieties have their own guide. The rest are cared for like their species.
  const own = byName.get(whole.replace(variety, ' $1'))
  if (own) return own
  const name = whole.replace(variety, '')
  const genus = species ? byGenus.get(name.split(' ')[0] ?? '') : undefined
  return byName.get(name) ?? genus ?? null
}
