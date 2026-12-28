/**
 * How often a moss pole needs something. See docs/care-guide.md before changing it. A pole belongs
 * to its pot, so these are the pot's, and never depend on the plants.
 */
import type { GuideFact, GuideSource } from './guide.js'

/** Wetting it, tying in new growth, and making it taller. */
export const poleJobs = ['WET_POLE', 'TIE_IN', 'EXTEND_POLE'] as const
export type PoleJob = (typeof poleJobs)[number]

/** What it's covered in. OTHER is anything that doesn't hold water, such as a plain stake. */
export const poleMaterials = ['MOSS', 'COIR', 'OTHER'] as const
export type PoleMaterial = (typeof poleMaterials)[number]

const rhsPothos: GuideSource = {
  name: 'Royal Horticultural Society (epipremnum)',
  url: 'https://www.rhs.org.uk/plants/epipremnum/growing-guide',
}
const rhsMonstera: GuideSource = {
  name: 'Royal Horticultural Society (Swiss cheese plants)',
  url: 'https://www.rhs.org.uk/plants/swiss-cheese-plants/how-to-grow-swiss-cheese-plants',
}
const wisconsinMonstera: GuideSource = {
  name: 'University of Wisconsin',
  url: 'https://hort.extension.wisc.edu/articles/monstera-deliciosa/',
}

/** The day every link above was last read. */
export const poleChecked = '2026-12-28'

/** Sources say to do these, and none says how often, so every number is an estimate. */
export const poleGuide = {
  WET_POLE: {
    days: 3,
    pausesInWinter: false,
    basis: 'ESTIMATE',
    note: "Roots only grow into a pole that stays damp. The sources don't say how often to wet it.",
    sources: [rhsPothos, rhsMonstera, wisconsinMonstera],
  },
  TIE_IN: {
    days: 30,
    pausesInWinter: true,
    basis: 'ESTIMATE',
    note: "Stems may need tying on until they root into the pole. The sources don't say how often to look.",
    sources: [rhsPothos, rhsMonstera],
  },
  EXTEND_POLE: {
    days: 90,
    pausesInWinter: true,
    basis: 'ESTIMATE',
    note: "The pole keeps a top-heavy plant upright. The sources don't say when to make it taller, so this is a reminder to look.",
    sources: [rhsMonstera],
  },
} satisfies Record<PoleJob, GuideFact & { days: number; pausesInWinter: boolean }>

/** Potluck's number for a pole. Null when it doesn't need that. */
export const poleDays = (job: PoleJob, material: PoleMaterial | null): number | null =>
  job === 'WET_POLE' && material === 'OTHER' ? null : poleGuide[job].days
