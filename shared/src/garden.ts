/**
 * The care guide's garden plants. They have no days, because outdoors depends on the weather (#34).
 * See docs/care-guide.md before changing it, and never rename or remove a published key.
 */
import type { GardenEntry } from './guide.js'
import {
  cypressPenn,
  droughtWisconsin,
  estimate,
  hostaIowa,
  hostaRhs,
  lilacIowa,
  speedwellMaryland,
  speedwellRhs,
  stated,
  treesIowa,
  tulipIowa,
  tulipRhs,
  workedOut,
} from './sources.js'

const usuallyNone = {
  what: 'Usually none',
  ...stated(treesIowa),
  note: 'If it grows poorly, fertilize in early spring before the leaves open, or in fall after they drop.',
}

const entries = {
  'norway-maple': {
    garden: true,
    name: 'Norway maple',
    names: ['norway maple', 'acer platanoides'],
    watering: {
      when: 'in long dry spells, once the soil is dry a finger deep',
      ...stated(droughtWisconsin),
      note: 'This is for trees and shrubs in general. One planted this year or last needs it most.',
    },
    feeding: usuallyNone,
    differs: [],
  },
  'sawara-cypress': {
    garden: true,
    name: 'Sawara cypress',
    names: [
      'sawara cypress',
      'sawara falsecypress',
      'japanese falsecypress',
      'chamaecyparis pisifera',
      'golden mop',
      'golden mop cypress',
    ],
    watering: {
      when: 'when the soil starts to dry, above all in hot weather',
      ...workedOut(
        "From liking moist soil that drains well, and turning brown inside when it's hot and dry.",
        cypressPenn,
      ),
    },
    feeding: { ...usuallyNone, note: 'If it grows poorly, fertilize in early spring or late fall.' },
    differs: [
      { ...droughtWisconsin, says: 'Water evergreens in fall too, until the ground freezes.' },
    ],
  },
  hosta: {
    garden: true,
    name: 'hosta',
    names: ['hosta', 'plantain lily'],
    genera: ['hosta'],
    watering: {
      when: 'in dry spells, to keep the soil damp 6 inches down',
      ...stated(hostaRhs),
    },
    feeding: { what: 'Once in spring, as the leaves come up', ...stated(hostaIowa) },
    differs: [
      { ...hostaRhs, says: 'In rich soil, a yearly layer of compost is enough. In a pot, fertilize monthly while it grows.' },
    ],
  },
  'common-lilac': {
    garden: true,
    name: 'common lilac',
    names: ['common lilac', 'syringa vulgaris'],
    watering: {
      when: 'in dry weather, above all in its first 2 or 3 years',
      ...stated(lilacIowa),
    },
    feeding: {
      what: 'Usually none',
      ...stated(lilacIowa),
      note: 'A little in early spring is fine. Too much gives leaves instead of flowers.',
    },
    differs: [],
  },
  tulip: {
    garden: true,
    name: 'tulip',
    names: ['tulip', 'garden tulip', 'tulipa', 'tulipa gesneriana'],
    limits: 'For garden tulips. Some wild kinds need different care.',
    watering: {
      when: "while it's growing, after 2 or 3 weeks without rain",
      ...stated(tulipRhs),
    },
    feeding: { what: 'Once, after it flowers', ...stated(tulipIowa) },
    differs: [
      {
        ...tulipRhs,
        says: 'Fertilize weekly with tomato fertilizer from March until the leaves turn yellow.',
      },
    ],
  },
  'slender-speedwell': {
    garden: true,
    name: 'slender speedwell',
    names: ['slender speedwell', 'creeping speedwell', 'veronica filiformis'],
    limits: 'It spreads by itself, and can take over a lawn.',
    watering: {
      when: 'only in long dry spells',
      ...estimate(
        'The sources say it copes with dry ground, but not when to water it.',
        speedwellRhs,
        speedwellMaryland,
      ),
    },
    feeding: {
      what: 'None',
      ...estimate(
        'The source says speedwells do better than grass in poor soil, but not whether to fertilize them.',
        speedwellMaryland,
      ),
    },
    differs: [],
  },
} satisfies Record<string, GardenEntry>

export type GardenKey = keyof typeof entries
export const garden: Record<GardenKey, GardenEntry> = entries
