/**
 * How often a cutting needs looking after while it grows roots. See docs/care-guide.md before
 * changing it. What it grows in decides, not what kind of plant it is.
 */
import { from, illinois, iowa, pennState, type GuideDryness, type GuideFact } from './sources.js'

export const propagationMethods = [
  'STEM_CUTTING',
  'LEAF_CUTTING',
  'DIVISION',
  'OFFSET',
  'AIR_LAYER',
  'OTHER',
] as const
export type PropagationMethod = (typeof propagationMethods)[number]

export const propagationMedia = ['WATER', 'SOIL', 'MOSS', 'PERLITE', 'LECA', 'OTHER'] as const
export type PropagationMedium = (typeof propagationMedia)[number]

const iowaCuttings = iowa('how-to/how-propagate-houseplants-stem-tip-cuttings')
const illinoisCuttings = illinois('houseplants/cuttings')
const pennCuttings = pennState('propagating-houseplants')
const montanaCuttings = from(
  'Montana State University',
  'https://www.montana.edu/extension/lila_extn/winter2026/cloningathome.html',
)

/** The day every link above was last read. */
export const propagationChecked = '2026-12-28'

const damp = (days: number): GuideFact & { days: number } => ({
  days,
  basis: 'ESTIMATE',
  note: "They say to keep it moist but not soaked, and not how often to water, so this is a reminder to look.",
  sources: [pennCuttings, iowaCuttings],
})

/** Days between fresh water, or between looks at whether it's still damp. Null without a number. */
export const mediumGuide = {
  WATER: {
    days: 7,
    basis: 'SOURCE',
    note: 'Iowa State says once or twice a week.',
    sources: [montanaCuttings, iowaCuttings],
  },
  SOIL: damp(3),
  PERLITE: damp(3),
  MOSS: damp(4),
  LECA: damp(7),
  OTHER: null,
} satisfies Record<PropagationMedium, (GuideFact & { days: number }) | null>

/** For anything but water, which is only changed. */
export const cuttingDryness: GuideDryness = {
  when: 'the top is starting to dry',
  basis: 'WORKED_OUT',
  sources: [pennCuttings, iowaCuttings],
}

/** When a cutting can have a pot of its own. */
export const readyRoots = {
  words: 'about an inch long',
  basis: 'SOURCE',
  sources: [iowaCuttings, illinoisCuttings],
} satisfies GuideFact & { words: string }

export const cuttingStages = ['STARTED', 'ROOTED', 'READY', 'POTTED'] as const
export type CuttingStage = (typeof cuttingStages)[number]

interface Days {
  rootedOn: string | null
  readyOn: string | null
  pottedOn: string | null
}
export const stageOf = ({ rootedOn, readyOn, pottedOn }: Days): CuttingStage =>
  pottedOn ? 'POTTED' : readyOn ? 'READY' : rootedOn ? 'ROOTED' : 'STARTED'
