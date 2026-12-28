/** Where the care guide gets its facts, and how each one says so. See docs/care-guide.md. */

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

export const from = (name: string, url: string): GuideSource => ({ name, url })
export const nybg = (page: string) => from('New York Botanical Garden', `https://libguides.nybg.org/${page}`)
export const wisconsin = (page: string) =>
  from('University of Wisconsin', `https://hort.extension.wisc.edu/articles/${page}/`)
export const iowa = (page: string) =>
  from('Iowa State University', `https://yardandgarden.extension.iastate.edu/${page}`)
export const illinois = (page: string) =>
  from('University of Illinois', `https://extension.illinois.edu/${page}`)
export const pennState = (page: string) =>
  from('Penn State University', `https://extension.psu.edu/${page}`)
export const rhs = (page: string) =>
  from('Royal Horticultural Society', `https://www.rhs.org.uk/plants/${page}`)
export const uconnOrchid = from(
  'University of Connecticut',
  'https://homegarden.cahnr.uconn.edu/factsheets/orchid-care-and-repotting',
)
export const uconnMonstera = from(
  'University of Connecticut',
  'https://homegarden.cahnr.uconn.edu/factsheets/monstera-deliciosa',
)
export const marylandOrchid = from('University of Maryland', 'https://extension.umd.edu/node/1019')
export const coloradoSpider = from(
  'Colorado State University',
  'https://planttalk.colostate.edu/topics/houseplants/1328-spider-plant',
)
export const purdueFern = from(
  'Purdue University',
  'https://ag.purdue.edu/department/hla/extension/extension-publications-library/ext-pubs/ho-141-w.html',
)

export const pothosWisconsin = wisconsin('pothos-epipremmum-aureum')
export const pothosPenn = pennState('pothos-as-a-houseplant')
export const monsteraPenn = pennState('monstera-as-a-houseplant')
export const spiderWisconsin = wisconsin('spider-plant-chlorophytum-comosum')
export const snakePenn = pennState('programs/master-gardener/counties/allegheny/news/snake-plants')
export const snakeRhs = rhs('sansevieria/how-to-grow-sansevieria')
export const snakeIllinois = illinois('houseplants/mother-law-tongue')
export const zzIowa = iowa('faq/i-recently-purchased-zz-plant-how-do-i-care-it')
export const fernWisconsin = wisconsin('boston-fern-nephrolepis-exaltata-bostoniensis')
export const orchidRhs = rhs('phalaenopsis/growing-guide')
export const fiddlePenn = pennState(
  'programs/master-gardener/counties/adams/news/fiddle-leaf-fig-ficus-lyrata',
)
export const figsRhs = {
  ...rhs('ornamental-figs/growing-guide'),
  name: 'Royal Horticultural Society (figs)',
}
export const rubberRhs = {
  ...rhs('95720/ficus-elastica/details'),
  name: 'Royal Horticultural Society (rubber plant)',
}
export const calatheaRhs = rhs('calathea/how-to-grow-calatheas')
export const hoyaIowa = iowa('how-to/all-about-hoyas')
export const hoyaRhs = rhs('hoya/how-to-grow')
export const peperomiaRhs = rhs('peperomia/how-to-grow-peperomia')
export const succulentIowa = iowa('how-to/growing-succulents-indoors')
export const succulentIllinois = illinois('blogs/good-growing/2017-12-13-stepping-world-succulents')

export const pearlsWisconsin = wisconsin('string-of-pearls-senecio-rowleyanus')
export const heartsWisconsin = wisconsin('string-of-hearts-ceropegia-woodii')
export const heartsRhs = rhs('74288/ceropegia-linearis-subsp-woodii/details')
export const ponytailWisconsin = wisconsin('ponytail-palm-beaucarnea-recurvata')
export const burroWisconsin = wisconsin('burros-tail-sedum-morganianum')
export const burroRhs = rhs('16969/sedum-morganianum/details')
export const cactiRhs = rhs('types/cacti-succulents/houseplants/growing-guide')
export const philodendronIowa = iowa('how-to/growing-philodendrons-home')
export const philodendronRhs = rhs('philodendron/growing-guide')
export const satinUconn = from(
  'University of Connecticut',
  'https://homegarden.cahnr.uconn.edu/2026/06/21/scindapsus/',
)
export const satinRhs = rhs('119870/scindapsus-pictus-argyraeus/details')
export const adansoniiRhs = rhs('11191/monstera-adansonii/details')
export const anthuriumRhs = rhs('anthuriums/how-to-grow-anthuriums')
export const alocasiaRhs = rhs('alocasia/growing-guide')
export const portodoraRhs = {
  ...rhs('193061/alocasia-portodora/details'),
  name: "Royal Horticultural Society ('Portodora')",
}
export const ctenantheRhs = rhs('5026/ctenanthe-burle-marxii/details')
export const senecioRhs = rhs('353579/caputia-tomentosa/details')
export const houseplantsRhs = rhs('types/houseplants/growing-guide')
export const dendrobiumRhs = rhs('dendrobium/how-to-grow-dendrobium')

const called = (source: GuideSource, what: string): GuideSource => ({
  ...source,
  name: `${source.name} (${what})`,
})
export const fernRhs = rhs('304352/nephrolepis-boston/details')
export const pothosRhs = called(rhs('91403/epipremnum-aureum/details'), 'golden pothos')
export const monsteraRhs = called(rhs('11192/monstera-deliciosa-f/details'), 'monstera')
export const zzRhs = called(rhs('19185/zamioculcas-zamiifolia/details'), 'ZZ plant')
export const pearlsRhs = called(rhs('17238/senecio-rowleyanus/details'), 'string of pearls')
export const ponytailRhs = called(rhs('1993/beaucarnea-recurvata/details'), 'ponytail palm')
export const pachiraRhs = called(rhs('12078/pachira-aquatica/details'), 'money tree')
export const euphorbiaRhs = called(rhs('7062/euphorbia-ingens/details'), 'a close relative')
export const nematanthusRhs = called(rhs('11444/nematanthus-gregarius/details'), 'goldfish plant')
export const harmfulRhs = from(
  'Royal Horticultural Society (harmful plants)',
  'https://www.rhs.org.uk/prevention-protection/potentially-harmful-garden-plants',
)
export const safeUconn = from(
  'University of Connecticut (safe and toxic houseplants)',
  'https://homegarden.cahnr.uconn.edu/factsheets/houseplants-safe-and-toxic-varieties/',
)
export const petsMaryland = from(
  'University of Maryland (houseplants and pets)',
  'https://extension.umd.edu/sites/extension.umd.edu/files/2021-07/MG%20Article-02-2021%20Are%20Your%20Houseplants%20Safe%20For%20Your%20Pet%20by%20Maritta%20Grau%20links%20updated%20LLS%207-21.pdf',
)
export const poisonousIllinois = called(
  illinois('blogs/ilriverhort/2015-11-29-poisonous-houseplants'),
  'poisonous houseplants',
)

// For the garden.
const hortAnswers = (query: string) =>
  from('University of Illinois', `https://web.extension.illinois.edu/hortanswers/${query}`)
export const mapleIllinois = hortAnswers('plantdetail.cfm?PlantID=168&PlantTypeID=7')
export const lilacIllinois = hortAnswers('PlantDetail.cfm?PlantID=456&PlantTypeID=8')
export const lilacIowa = iowa('faq/can-i-do-anything-encourage-lilac-flower')
export const hostaIllinois = illinois('flowers/plantain-lily-hosta')
export const hostaIowa = iowa('how-to/all-about-hostas')
export const hostaRhs = rhs('hosta/growing-guide')
export const springPlantsPenn = pennState('spring-plants-that-are-poisonous-to-horses-dogs-and-barn-cats')
export const tulipIowa = iowa('how-to/all-about-tulips')
export const tulipRhs = rhs('tulip/growing-guide')
export const tulipPageRhs = called(rhs('18512/tulipa-gesneriana/details'), 'garden tulip')
export const cypressPenn = pennState('evergreen-shrubs-and-trees-for-pennsylvania')
export const cypressRhs = rhs('89776/chamaecyparis-pisifera-golden-mop/details')
export const speedwellRhs = rhs('85450/veronica-filiformis/details')
export const speedwellMaryland = from(
  'University of Maryland',
  'https://extension.umd.edu/resource/speedwells-identification-and-management',
)
export const droughtWisconsin = wisconsin('drought-and-watering-ornamental-plants')
export const treesIowa = called(
  iowa('faq/should-i-fertilize-established-trees-and-shrubs'),
  'trees and shrubs',
)

export const stated = (...sources: GuideSource[]) => ({ basis: 'SOURCE' as const, sources })
export const workedOut = (note: string, ...sources: GuideSource[]) => ({
  basis: 'WORKED_OUT' as const,
  note,
  sources,
})
export const estimate = (note: string, ...sources: GuideSource[]) => ({
  basis: 'ESTIMATE' as const,
  note,
  sources,
})
