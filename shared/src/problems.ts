/**
 * Common pests and diseases indoors: what they look like and what to do. See docs/care-guide.md
 * before changing it. A treatment starts with these numbers, and keeps its own from then on.
 */
import { from, pennState, type GuideFact } from './sources.js'

export const problemKinds = [
  'SPIDER_MITES',
  'APHIDS',
  'MEALYBUGS',
  'SCALE',
  'WHITEFLIES',
  'THRIPS',
  'FUNGUS_GNATS',
  'ROOT_ROT',
  'LEAF_SPOT',
  'POWDERY_MILDEW',
  'OTHER',
] as const
export type ProblemKind = (typeof problemKinds)[number]

const minnesota = from(
  'University of Minnesota',
  'https://extension.umn.edu/product-and-houseplant-pests/insects-indoor-plants',
)
const kentucky = from('University of Kentucky', 'https://entomology.mgcafe.uky.edu/ef406')
const colorado = from(
  'Colorado State University',
  'https://extension.colostate.edu/resource/managing-houseplant-pests',
)
const clemson = from(
  'Clemson University',
  'https://hgic.clemson.edu/factsheet/houseplant-diseases-disorders/',
)
const penn = pennState('pest-and-disease-problems-of-indoor-plants')

/** The day every link above was last read. */
export const problemsChecked = '2026-12-28'

export interface ProblemEntry {
  /** As in "Treat for spider mites". */
  name: string
  signs: string
  steps: string[]
  /** What the treatment field starts with. */
  treatment: string
  /** Days between treatments, and how many before looking whether it's gone. */
  again: GuideFact & { days: number }
  times: number
  /** Which plants it could have reached: any in the room, or only the ones sharing its soil. */
  near: 'ROOM' | 'POT'
  /** Where the signs and steps come from. */
  sources: GuideFact['sources']
}

const weekly = (...sources: GuideFact['sources']) => ({
  days: 7,
  basis: 'ESTIMATE' as const,
  note: "The sources say to repeat it, but not how often. The product's label wins.",
  sources,
})
const lookAgain = (...sources: GuideFact['sources']) => ({
  days: 14,
  basis: 'ESTIMATE' as const,
  note: "The sources don't say when to look again, so this is a reminder to.",
  sources,
})

export const problemGuide = {
  SPIDER_MITES: {
    name: 'spider mites',
    signs: 'Tiny pale flecks on the leaves, which turn yellow or bronze, and fine webbing.',
    steps: [
      'Rinse the whole plant with water, mostly under the leaves.',
      'Treat with horticultural oil or insecticidal soap, under the leaves too.',
      'Wash your hands and tools before you touch another plant.',
    ],
    treatment: 'Rinse, then horticultural oil or insecticidal soap',
    again: {
      days: 10,
      basis: 'SOURCE',
      note: 'Kentucky says at least twice, 10 days apart, for mites that hatch later.',
      sources: [kentucky],
    },
    times: 2,
    near: 'ROOM',
    sources: [minnesota, colorado],
  },
  APHIDS: {
    name: 'aphids',
    signs: 'Small soft insects in groups under buds and on new growth, and sticky leaves.',
    steps: ['Rinse them off with a strong spray of water.', 'Treat what stays with insecticidal soap.'],
    treatment: 'Rinse, then insecticidal soap',
    again: weekly(minnesota),
    times: 3,
    near: 'ROOM',
    sources: [minnesota, colorado],
  },
  MEALYBUGS: {
    name: 'mealybugs',
    signs: 'White, cottony bits where leaves join the stem, and sticky leaves.',
    steps: [
      'Dab each one with a cotton swab dipped in rubbing alcohol, or pick it off.',
      'Treat with insecticidal soap. Try it on one leaf first.',
      'Look at the roots too, because they can live there.',
    ],
    treatment: 'Swab with rubbing alcohol, then insecticidal soap',
    again: weekly(minnesota, colorado),
    times: 3,
    near: 'ROOM',
    sources: [minnesota, colorado],
  },
  SCALE: {
    name: 'scale',
    signs: "Brown, gray or white bumps on stems and leaves that don't move, and sometimes sticky leaves.",
    steps: ['Rub or scrape them off gently.', 'Treat with horticultural oil.'],
    treatment: 'Scrape off, then horticultural oil',
    again: {
      days: 21,
      basis: 'SOURCE',
      note: 'Kentucky says to repeat it in 3 weeks, then as needed.',
      sources: [kentucky],
    },
    times: 2,
    near: 'ROOM',
    sources: [minnesota, colorado],
  },
  WHITEFLIES: {
    name: 'whiteflies',
    signs: 'Tiny white flies that flutter up when you touch the plant, and pale or falling leaves.',
    steps: [
      'Hang a yellow sticky card beside the plant to catch the flies.',
      'Treat under the leaves with insecticidal soap or horticultural oil.',
    ],
    treatment: 'Insecticidal soap under the leaves',
    again: {
      days: 7,
      basis: 'SOURCE',
      note: 'Kentucky says it may take several treatments, a week apart.',
      sources: [kentucky],
    },
    times: 3,
    near: 'ROOM',
    sources: [minnesota, colorado],
  },
  THRIPS: {
    name: 'thrips',
    signs: 'Silvery patches with tiny dark specks on the leaves, and flowers that open misshapen.',
    steps: [
      'Rinse the plant.',
      'Treat with insecticidal soap or horticultural oil. It misses the ones in the soil, so repeat it.',
      'Hang a yellow or blue sticky card to catch the adults.',
    ],
    treatment: 'Rinse, then insecticidal soap',
    again: weekly(minnesota, colorado),
    times: 3,
    near: 'ROOM',
    sources: [minnesota, colorado],
  },
  FUNGUS_GNATS: {
    name: 'fungus gnats',
    signs: 'Small dark flies around the soil and windows.',
    steps: [
      'Let the top of the soil dry between waterings, if the plant can take it.',
      'Hang a yellow sticky card near the soil.',
      'For the larvae, treat the soil with Bti, a bacteria sold for gnats.',
    ],
    treatment: 'Bti in the soil',
    again: weekly(minnesota),
    times: 3,
    near: 'ROOM',
    sources: [minnesota, colorado],
  },
  ROOT_ROT: {
    name: 'root rot',
    signs: 'Wilting while the soil is wet, and roots that are brown or black and soft.',
    steps: [
      'Take it out of the pot and cut off the soft roots.',
      'Repot it in fresh soil and a clean pot that drains.',
      "Water less from now on. If most roots are soft, it probably can't be saved.",
    ],
    treatment: 'Cut off soft roots and repot',
    again: lookAgain(clemson, penn),
    times: 1,
    near: 'POT',
    sources: [clemson, penn],
  },
  LEAF_SPOT: {
    name: 'leaf spot',
    signs: 'Small brown spots with yellow edges, sometimes in rings.',
    steps: ['Take off the marked leaves and throw them out.', 'Keep the leaves dry, and give it moving air.'],
    treatment: 'Take off marked leaves',
    again: lookAgain(clemson, penn),
    times: 1,
    near: 'ROOM',
    sources: [clemson, penn],
  },
  POWDERY_MILDEW: {
    name: 'powdery mildew',
    signs: 'White powder on the leaves, or dry, brown, papery spots.',
    steps: ['Take off the worst leaves.', "Give it moving air and more space, and don't overwater."],
    treatment: 'Take off the worst leaves',
    again: lookAgain(clemson, penn),
    times: 1,
    near: 'ROOM',
    sources: [clemson, penn],
  },
} satisfies Record<Exclude<ProblemKind, 'OTHER'>, ProblemEntry>

export const problemOf = (kind: ProblemKind): ProblemEntry | undefined =>
  kind === 'OTHER' ? undefined : problemGuide[kind]

/** Keeping it away from others, for anything that spreads. */
export const apartAdvice: GuideFact & { says: string } = {
  says: 'Keep it away from your other plants until the problem is gone.',
  basis: 'SOURCE',
  sources: [minnesota, kentucky, penn],
}

/** What a problem starts with when it isn't one of the above. */
export const otherProblem = { days: 14, times: 1 } as const
