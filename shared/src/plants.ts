import { z } from 'zod'
import { airLevels, readingKinds } from './air.js'
import { fitRuleKeys, soilFeels, soilMixes, windowDistances, windows } from './fit.js'
import { guideKeys } from './guide.js'
import { poleJobs, poleMaterials } from './pole.js'
import { problemKinds } from './problems.js'
import { propagationMedia, propagationMethods } from './propagation.js'
import { sameIngredient, soilReasons } from './soil.js'
import { supplyKinds, supplyLevels } from './supplies.js'

export const environments = ['INDOOR', 'OUTDOOR'] as const
export const containerTypes = [
  'POT',
  'HANGING_BASKET',
  'WINDOW_BOX',
  'PLANTER',
  'RAISED_BED',
  'GLASS',
  'OTHER',
] as const
export const containerMaterials = [
  'TERRACOTTA',
  'GLAZED_CERAMIC',
  'PLASTIC',
  'FABRIC',
  'WOOD',
  'METAL',
  'CONCRETE',
  'GLASS',
  'OTHER',
] as const

const id = z.string().min(1).max(32)
const text = (max: number) => z.string().trim().min(1).max(max)
const sizeMm = z.number().int().positive().max(10_000)
/** A calendar day, YYYY-MM-DD, with no time zone. */
const day = z.iso.date()

// What the API accepts. Unknown fields are refused, so a typo can't be lost.

export const locationInput = z.strictObject({
  name: text(100),
  environment: z.enum(environments),
})

const sensorId = z.string().max(255).regex(/^sensor\.[a-z0-9_]+$/).nullable()
/** Which sensors measure a room. Null for none. */
export const roomSensorsInput = z.strictObject({ temperature: sensorId, humidity: sensorId })

/** The light where a pot stands. */
const light = z.object({
  window: z.enum(windows).nullable(),
  /** From that window. Set only when it faces a known way. */
  distance: z.enum(windowDistances).nullable(),
  /** Hours a day. */
  growLightHours: z.number().int().min(1).max(24).nullable(),
})
const lightInput = light.strict().refine(
  ({ window, distance }) => (window !== null && window !== 'NONE') === (distance !== null),
  { message: 'Say how far it is from the window.', path: ['distance'] },
)

/** What's known about a moss pole. */
const pole = z.object({
  material: z.enum(poleMaterials).nullable(),
  heightMm: sizeMm.nullable(),
  /** Counted as the first time it was wet, and the plant tied to it. */
  addedOn: day.nullable(),
})

const containerFields = {
  name: text(100).nullable(),
  type: z.enum(containerTypes),
  material: z.enum(containerMaterials).nullable(),
  diameterMm: sizeMm.nullable(),
  heightMm: sizeMm.nullable(),
  hasDrainage: z.boolean().nullable(),
  /** What kind of mix it is, which changes dates. `soil` is only a note. */
  soilMix: z.enum(soilMixes).nullable(),
  /** One of the home's own recipes, which decides `soilMix`. Changing `soilMix` without it clears it. */
  recipeId: id.nullable(),
  soil: text(500).nullable(),
  /** Null for none, which also forgets its schedule. */
  pole: pole.strict().nullable(),
  locationId: id.nullable(),
  /** It belongs to the spot, so a new location without it clears it. */
  light: lightInput.nullable(),
}
export const containerPatch = z.strictObject(containerFields).partial()
export const containerInput = containerPatch.required({ type: true })

/** A soil recipe of the home's own. */
export const recipeInput = z.strictObject({
  name: text(100),
  /** The mix it dries like, which is all that changes dates. */
  mix: z.enum(soilMixes),
  parts: z
    .array(z.strictObject({ name: text(60), parts: z.number().int().min(1).max(100) }))
    .min(1, 'Add at least one ingredient.')
    .max(12)
    .refine(
      (parts) => parts.every((part, i) => parts.findIndex(({ name }) => sameIngredient(name, part.name)) === i),
      'Put each ingredient in once.',
    ),
  notes: text(1000).nullable(),
})

/** Something kept at home for the plants. */
export const supplyInput = z.strictObject({
  /** For soil, the same name as in recipes, so they can say what's missing. */
  name: text(60),
  kind: z.enum(supplyKinds),
  level: z.enum(supplyLevels),
  notes: text(1000).nullable(),
})
export const supplyPatch = supplyInput.partial()

/** New soil in a pot: logs the job, and what it is now. */
export const freshSoilInput = z.strictObject({
  on: day,
  /** Null when it's something else, or nobody knows. */
  soilMix: containerFields.soilMix,
  recipeId: containerFields.recipeId,
  /** Its width, if that wasn't known yet. */
  diameterMm: sizeMm.optional(),
})

/** Where a plant goes: into a container, or into water or the ground. */
export const destination = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('CONTAINER'), containerId: id }),
  z.strictObject({ kind: z.literal('WATER'), locationId: id.nullable() }),
  z.strictObject({ kind: z.literal('GROUND'), locationId: id.nullable() }),
])

/** An entry in the care guide. */
const guideKey = z.enum(guideKeys)

export const plantPatch = z
  .strictObject({
    nickname: text(100).nullable(),
    species: text(200).nullable(),
    guide: guideKey.nullable(),
    /** How often to suggest a new photo. Null for never. */
    photoMonths: z.number().int().min(1).max(12).nullable(),
    /** Null makes it shared. */
    ownerId: id.nullable(),
  })
  .partial()
export const moveInput = z.strictObject({ to: destination, on: day })
export const plantInput = z
  .strictObject({
    nickname: text(100).nullish(),
    species: text(200).nullish(),
    guide: guideKey.nullish(),
    ownerId: id.nullish(),
    to: destination,
    on: day,
  })
  .refine((plant) => plant.nickname || plant.species, {
    message: 'Give the plant a nickname or a species.',
    path: ['nickname'],
  })

const propagation = z.object({
  method: z.enum(propagationMethods),
  /** What it grows roots in, which decides its care until it's potted up. */
  medium: z.enum(propagationMedia),
  startedOn: day,
  /** Each is null when it hasn't happened yet, or nobody saw the day. */
  rootedOn: day.nullable(),
  readyOn: day.nullable(),
  pottedOn: day.nullable(),
})
/** One for a cutting, two for a cross. */
const parentIds = z
  .array(id)
  .max(2)
  .refine((ids) => new Set(ids).size === ids.length, 'Pick each parent once.')

/** Adds cuttings from one plant, each as a plant of its own. */
export const cuttingsInput = z
  .strictObject({
    /** What isn't given comes from the parent: its species, guide and owner, and a name made from its own. */
    parentIds,
    nickname: text(90).nullish(),
    species: text(200).nullish(),
    guide: guideKey.nullish(),
    ownerId: id.nullish(),
    method: z.enum(propagationMethods),
    medium: z.enum(propagationMedia),
    on: day,
    count: z.number().int().min(1).max(20),
    /** NEW makes what they grow in: one to share, or one each. */
    to: z.union([
      destination,
      z.strictObject({ kind: z.literal('NEW'), together: z.boolean(), locationId: id.nullable() }),
    ]),
  })
  .refine(({ parentIds, nickname, species }) => parentIds.length > 0 || nickname || species, {
    message: 'Pick the plant it came from, or give it a nickname or a species.',
    path: ['nickname'],
  })

/** Changes what's known. For a plant that isn't followed as a cutting yet, it needs the first three. */
export const propagationPatch = z.strictObject({ ...propagation.shape, parentIds }).partial()

/** Every parent that's known, for any plant. */
export const parentsInput = z.strictObject({ parentIds })

/** `to` is null when it stays in the pot it's in. */
export const potUpInput = z.strictObject({
  on: day,
  to: destination.nullable(),
  /** It got water in its new pot that day. */
  watered: z.boolean(),
})

export const plantEndings = ['DIED', 'GIVEN_AWAY', 'SOLD', 'LOST'] as const
/** What likely killed a plant, as someone's best guess. */
export const lossCauses = [
  'TOO_MUCH_WATER',
  'TOO_LITTLE_WATER',
  'TOO_LITTLE_LIGHT',
  'TOO_MUCH_SUN',
  'TOO_COLD',
  'DRY_AIR',
  'PESTS',
  'DISEASE',
  'MOVE',
  'OLD_AGE',
] as const
export const endingInput = z.strictObject({
  how: z.enum(plantEndings),
  on: day,
  /** Only for one that died. Null when nobody knows. */
  cause: z.enum(lossCauses).nullable().default(null),
  notes: text(1000).nullable(),
})

/** CHANGE_WATER is only for a plant in water. It's logged as WATER, but has its own number. */
export const scheduleKinds = ['WATER', 'FERTILIZE', 'CHANGE_WATER'] as const

const everyDays = z.number().int().min(1).max(365)
/** How often one plant needs something. */
const numbers = z.strictObject({
  /** In the growing season, or all year if winter is no different. */
  days: everyDays,
  /** Null when winter is no different, or it pauses. */
  winterDays: everyDays.nullable(),
  pausesInWinter: z.boolean(),
})
const allYear = numbers.refine((n) => n.winterDays === null && !n.pausesInWinter, {
  message: 'Changing the water has one number all year.',
})
/** No date wanted, even if the care guide has a number. */
const off = z.literal('OFF')
/** Null clears one, so it follows the care guide if there is one. Leaving one out keeps it. */
export const schedulePatch = z
  .strictObject({
    WATER: numbers.refine((n) => !n.pausesInWinter, "Watering can't pause.").or(off).nullable(),
    FERTILIZE: numbers
      .refine((n) => !(n.pausesInWinter && n.winterDays), "It can't pause and have a winter number.")
      .or(off)
      .nullable(),
    CHANGE_WATER: allYear.nullable(),
  })
  .partial()

/** Every job that can have a date. The last three are a moss pole's. */
export const jobKinds = [...scheduleKinds, ...poleJobs] as const

const poleNumber = everyDays.or(off).nullable()
/** Null goes back to Potluck's number. Leaving one out keeps it. */
export const poleSchedulePatch = z
  .strictObject({ WET_POLE: poleNumber, TIE_IN: poleNumber, EXTEND_POLE: poleNumber })
  .partial()

/** How to tell when it's winter at home. */
export const seasonSchema = z.discriminatedUnion('kind', [
  /** Whole degrees, south is negative. That's close enough, and doesn't say where home is. */
  z.strictObject({ kind: z.literal('DAY_LENGTH'), latitude: z.number().int().min(-90).max(90) }),
  /** Switched by hand. */
  z.strictObject({ kind: z.literal('GROWING') }),
  z.strictObject({ kind: z.literal('WINTER') }),
])

/** Whether a plant had new growth that day. Null takes the answer back. */
export const growthInput = z.strictObject({ on: day, growing: z.boolean().nullable() })

/** Care of a whole pot, which counts for every plant in it. */
export const potCare = ['WATER', 'FERTILIZE', 'FLUSH', 'FRESH_SOIL', 'ROTATE'] as const
/** Care of one plant. CUSTOM can be either, and a pole's jobs belong to its pot. */
export const plantCare = ['PRUNE', 'CLEAN_LEAVES', 'MIST'] as const
export const careKinds = [...potCare, ...plantCare, ...poleJobs, 'CUSTOM'] as const

const careFields = {
  on: day,
  /** Only for WATER. */
  amountMl: z.number().int().positive().max(100_000).nullable(),
  /** What a CUSTOM entry was. */
  customName: text(100).nullable(),
  notes: text(1000).nullable(),
}
export const careDay = z.object({ on: day })
export const carePatch = z.strictObject(careFields).partial()
const potTarget = z.strictObject({ kind: z.literal('CONTAINER'), containerId: id })
const plantTarget = z.strictObject({ kind: z.literal('PLANT'), plantId: id })
const careTarget = z.discriminatedUnion('kind', [potTarget, plantTarget])
/** Saves one entry for each kind on each pot or plant, or nothing at all. */
export const careInput = carePatch.required({ on: true }).extend({
  to: z
    .array(careTarget)
    .min(1)
    .max(500)
    .refine(
      (to) => new Set(to.map((t) => ('plantId' in t ? t.plantId : t.containerId))).size === to.length,
      'Pick each pot or plant once.',
    ),
  kinds: z
    .array(z.enum(careKinds))
    .min(1)
    .refine((kinds) => new Set(kinds).size === kinds.length, 'Pick each kind once.'),
  /**
   * Entries from that day the person has seen, and wants another on top of. Without them, a second
   * watering or fertilizing on one day is refused.
   */
  seen: z.array(id).max(1000).optional(),
})

/** From one plant's form, where someone ticks care for the plant and for its pot together. */
export const plantCareInput = careInput.extend({
  /** Water, fertilizer, soil and pole care go on the pot the plant was in that day. */
  withPot: z.literal(true),
  to: z.tuple([plantTarget]),
})

// What the API returns.

const reading = z
  .object({
    now: z.number(),
    average: z.number().nullable(),
    low: z.number().nullable(),
    level: z.enum(airLevels).nullable(),
  })
  .nullable()
export const locationSchema = z.object({
  id,
  name: z.string(),
  environment: z.enum(environments),
  /** From its sensors. Left out when none is linked, or none has said anything for a day. */
  air: z.object({ temperature: reading, humidity: reading }).optional(),
})
/** Null when this Potluck isn't connected to Home Assistant. */
export const roomSensorsSchema = z
  .object({
    /** What can be linked. Null when Home Assistant can't be reached. */
    sensors: z
      .array(z.object({ id: z.string(), name: z.string(), kind: z.enum(readingKinds), now: z.number().nullable() }))
      .nullable(),
    links: z.array(
      z.object({ locationId: id, kind: z.enum(readingKinds), sensorId: z.string(), working: z.boolean() }),
    ),
  })
  .nullable()
const plantSummary = z.object({
  id,
  nickname: z.string().nullable(),
  species: z.string().nullable(),
})
export const containerSummary = z.object({
  id,
  name: z.string().nullable(),
  type: z.enum(containerTypes),
  material: z.enum(containerMaterials).nullable(),
  diameterMm: z.number().nullable(),
  location: locationSchema.nullable(),
})
export const careEntrySchema = z.object({
  id,
  kind: z.enum(careKinds),
  /** The pot, if it was care of a whole pot. */
  container: containerSummary.nullable(),
  on: day,
  amountMl: z.number().nullable(),
  customName: z.string().nullable(),
  notes: z.string().nullable(),
  /** When it was saved, which can be long after the day it was done. */
  loggedAt: z.iso.datetime(),
  /** Who logged it, or null when nobody was signed in. */
  by: z.object({ id, name: z.string() }).nullable(),
  /** They asked Claude to log it. */
  withClaude: z.boolean(),
  /** A plant sitter logged it, through their link. */
  bySitter: z.boolean().optional(),
  /** Someone ticked it off in Home Assistant. */
  inHomeAssistant: z.boolean().optional(),
})
/** Sent when care is refused because it was already done that day: the latest for each. */
export const alreadySchema = z.array(
  z.object({
    /** The pot or plant. */
    to: id,
    entry: careEntrySchema,
  }),
)

/** Putting off one job without logging any care. Saved for everyone, and over once the job is done. */
export const postponeInput = z.strictObject({
  to: careTarget,
  job: z.enum(jobKinds),
  /** The day it was decided, where the person is. */
  on: day,
  /** When to ask again. Null skips it once: the next date counts from `on`, as if it was done. */
  until: day.nullable(),
})

/** How a pot's soil felt. Anything but damp also logs the watering it was ready for. */
export const soilCheckInput = z.strictObject({ soil: z.enum(soilFeels), on: day })
export const soilCheckSchema = z.object({
  id,
  /** 1 when it made the waits longer, -1 for shorter, and 0 for no change. */
  step: z.number(),
  /** When to check again, if it was due and still damp. */
  askOn: day.nullable(),
})

/** Flushing soaks the soil, so it counts as a watering. */
export const wateringKinds = ['WATER', 'FLUSH'] as const satisfies readonly (typeof careKinds)[number][]

/** When something is next needed, worked out from when it was last done. */
const dueSchema = z.union([
  z.object({
    on: day,
    /** What it's counted from: when it was last done, or skipped. */
    last: day,
    /**
     * Set when someone put it off. `on` stays the worked out day, so a wait until later is in
     * `until`. That's null when it was skipped, and `on` already counts from then. When `damp`,
     * it's because the soil still was, and `id` is the soil check's.
     */
    postponed: z
      .object({ id, on: day, until: day.nullable(), damp: z.boolean() })
      .nullable(),
    /** Whose number it is. In a shared pot, the plant that needs it first. Null for a moss pole. */
    plantId: id.nullable(),
    /** Others in the pot with no date for this, so any of them could need it sooner. */
    uncounted: z.array(id),
    numbers,
    /** The day by the guide's own days, without the pot, soil, light and checks. Null when they change nothing. */
    usual: day.nullable(),
    /** Which number it used. BETWEEN is part of each. */
    season: z.enum(['ALL_YEAR', 'GROWING', 'WINTER', 'BETWEEN']),
    /** It's winter now, and this waits until it's over. */
    paused: z.boolean(),
    /** Whether it's mostly winter today. */
    winterNow: z.boolean(),
  }),
  z.object({
    on: z.null(),
    why: z.enum(['OUTDOORS', 'NO_NUMBER', 'NEVER_DONE', 'NO_SEASON', 'PAUSED', 'NOT_WANTED']),
  }),
])
export const nextCareSchema = z.object({
  /** For a plant in water, when to change it. */
  water: dueSchema,
  /** Null for a plant in water, and for a jar of cuttings in water. */
  fertilizer: dueSchema.nullable(),
  /** Null without a moss pole. Apart from watering, because a pole dries out faster than soil. */
  pole: z.record(z.enum(poleJobs), dueSchema).nullable(),
})
/** The numbers in use, wherever they came from. */
const scheduleSchema = z.record(z.enum(scheduleKinds), numbers.nullable())
/**
 * Whose numbers those are. OFF means no date is wanted, and null that there's no number. MEDIUM is a
 * cutting's, from what it grows in. Its fertilizer is always that with no number: it gets none yet.
 */
const followsSchema = z.record(
  z.enum(scheduleKinds),
  z.enum(['OWN', 'GUIDE', 'MEDIUM', 'OFF']).nullable(),
)

const problemFields = {
  kind: z.enum(problemKinds),
  /** What it is when it's OTHER, and null when nobody knows. */
  name: text(100).nullable(),
  /** The day it was found. */
  on: day,
  notes: text(1000).nullable(),
  treatment: text(500).nullable(),
  /** Between treatments, and from the last one until it's time to see if it's gone. */
  everyDays,
  /** How many treatments are planned. */
  times: z.number().int().min(1).max(99),
  /** Kept away from other plants. */
  apart: z.boolean(),
}
const onlyOtherIsNamed = {
  check: ({ kind, name }: { kind?: string; name?: string | null }) => kind === 'OTHER' || !name,
  message: { message: 'Only a problem that is not on the list has a name.', path: ['name'] },
}
export const problemInput = z
  .strictObject({
    ...problemFields,
    /** The first treatment was that day too. */
    treated: z.boolean(),
  })
  .refine(onlyOtherIsNamed.check, onlyOtherIsNamed.message)
/** Everything about it at once, so its name can't outlast its kind. */
export const problemEdit = z
  .strictObject(problemFields)
  .refine(onlyOtherIsNamed.check, onlyOtherIsNamed.message)
export const treatmentInput = z.strictObject({ on: day })
export const problemEndings = ['GONE', 'STOPPED'] as const
export const problemEnding = z.strictObject({ how: z.enum(problemEndings), on: day })
/** The day the plants near it were looked at, and the ones that have it too. */
export const nearbyInput = z.strictObject({ on: day, plantIds: z.array(id).max(200) })

/** A pest or disease on one plant, and its treatment. */
const problemSchema = z.object({
  id,
  ...problemFields,
  /** Newest first. */
  treatments: z.array(z.object({ id, on: day, by: z.object({ id, name: z.string() }).nullable() })),
  /** The last time someone looked at the plants near it. */
  nearbyOn: day.nullable(),
  ended: problemEnding.nullable(),
  /** TREAT until the planned treatments are done, then CHECK if it's gone. Null once it ended. */
  next: z.object({ job: z.enum(['TREAT', 'CHECK']), on: day }).nullable(),
})

/** A picture of a plant. The picture itself is at /api/photos/:id, or /api/photos/:id/small. */
export const photoSchema = z.object({ id, on: day, width: z.number(), height: z.number() })
export const photoDay = z.strictObject({ on: day })

const stay = {
  startedOn: day,
  endedOn: day.nullable(),
  /** Someone asked Claude to add or move it. */
  withClaude: z.boolean(),
}

const placementSchema = z.object({
  id,
  kind: z.enum(['CONTAINER', 'WATER', 'GROUND']),
  container: containerSummary.nullable(),
  /** The container's location now, or the plant's own if it has no container. */
  location: locationSchema.nullable(),
  ...stay,
})
export const plantSchema = plantSummary.extend({
  placement: placementSchema.nullable(),
  /** For a plant with no pot: its own, or its last pot's. In a pot, see the container's. */
  lastWatering: careEntrySchema.nullable(),
  guide: guideKey.nullable(),
  /** The latest one. */
  photo: photoSchema.nullable(),
  photoMonths: z.number().nullable(),
  /** Whose it is, or null when it's shared. */
  owner: z.object({ id, name: z.string() }).nullable(),
  /** How it was grown from another plant, if it was. */
  propagation: propagation.nullable(),
  /** The plants it came from, which may be gone by now. */
  parents: z.array(plantSummary),
  /** Set once it's gone. Those aren't in the list of plants. */
  ended: z
    .object({
      how: z.enum(plantEndings),
      on: day,
      cause: z.enum(lossCauses).nullable(),
      notes: z.string().nullable(),
    })
    .nullable(),
  schedule: scheduleSchema,
  follows: followsSchema,
  /**
   * How its pot, soil, light and soil checks changed the guide's watering days, which are in
   * `usual`. The result is in `schedule`. Null when nothing did, or the number is someone's own.
   */
  fit: z
    .object({
      usual: numbers,
      by: z.array(z.object({ rule: z.enum(fitRuleKeys), times: z.number() })),
      /** Together they went past the limits, so the limit was used. */
      limited: z.boolean(),
      /** Tenths longer the wait got from soil checks, or shorter when it's below 0. */
      learned: z.number(),
    })
    .nullable(),
  /** At the end of winter, whether to ask about new growth. Null when an answer would change nothing. */
  growth: z
    .object({
      /** This year's. After `askAgain`, "not yet" doesn't count any more. */
      answer: z.object({ on: day, growing: z.boolean(), askAgain: day.nullable() }).nullable(),
      ask: z.boolean(),
    })
    .nullable(),
  /** Its pot's, or its own if it has none. */
  next: nextCareSchema.nullable(),
  /** Pests and diseases it has or had, the latest found first. */
  problems: z.array(problemSchema),
})
export const plantDetailSchema = plantSchema.extend({
  /** Newest first. */
  photos: z.array(photoSchema),
  /** Newest first, including where it is now. */
  history: z.array(placementSchema),
  /** Newest first: its own, and its pots' while it was in them or, for a first plant, before it was added. */
  care: z.array(careEntrySchema),
})
export const recipeSchema = z.object({
  id,
  name: z.string(),
  mix: z.enum(soilMixes),
  parts: z.array(z.object({ name: z.string(), parts: z.number() })),
  notes: z.string().nullable(),
})
export const supplySchema = supplyInput.extend({ id })
/** Long enough for a season away. Past that, dates this far ahead say little. */
export const longestTripDays = 180
/** The day they leave, and the day they're back. */
export const tripInput = z
  .object({ startsOn: day, endsOn: day })
  .refine(({ startsOn, endsOn }) => endsOn > startsOn, {
    message: 'Choose a day after the day you leave.',
    path: ['endsOn'],
  })
  .refine(({ startsOn, endsOn }) => Date.parse(endsOn) - Date.parse(startsOn) <= longestTripDays * 24 * 60 * 60 * 1000, {
    message: `Potluck can plan for up to ${longestTripDays} days away.`,
    path: ['endsOn'],
  })
/** The trip that's planned or going on, and only the pots and potless plants it matters to. */
export const tripSchema = z
  .object({
    id,
    startsOn: day,
    endsOn: day,
    waterings: z.array(
      z.object({
        /** Of the pot, or of a plant with none. */
        id,
        /** Water it before leaving: it's due by then, or a little early saves a visit. */
        before: z.enum(['DUE', 'EARLY']).nullable(),
        /** The days it needs water while everyone is away. */
        away: z.array(day),
      }),
    ),
    /** The plant sitter's link, or null while there's none. */
    sitter: z.object({ link: z.url(), notes: z.string().nullable() }).nullable(),
    /** This Potluck has an address for sitters. */
    sitterReady: z.boolean(),
  })
  .nullable()
export const sitterInput = z.object({ notes: z.string().trim().max(1000).nullable() })
/** All that a plant sitter's link shows. Nothing about who lives here, or any other plant. */
export const sitSchema = z.object({
  startsOn: day,
  endsOn: day,
  /** Where the plants are. Ticks count for this day. */
  today: day,
  notes: z.string().nullable(),
  tasks: z.array(
    z.object({
      /** Of the pot, or of a plant with none. */
      id,
      job: z.enum(['WATER', 'CHANGE_WATER']),
      pot: containerSummary.omit({ id: true, location: true }).nullable(),
      room: z.string().nullable(),
      plants: z.array(
        z.object({ nickname: z.string().nullable(), species: z.string().nullable(), photo: id.nullable() }),
      ),
      /** How the soil should feel first, such as "the top inch is dry". */
      when: z.string().nullable(),
      /** What it got last time. */
      amountMl: z.number().nullable(),
      /** The days it needs water, from today on. */
      days: z.array(day),
      /** The entry a sitter logged today. */
      done: id.nullable(),
    }),
  ),
})
export const sitDone = z.object({ id })

/** The mix that suits a pot, or null when nothing in it has a guide that says. */
export const soilSuggestionSchema = z
  .object({
    mix: z.enum(soilMixes),
    plantId: id,
    usual: z.enum(soilMixes),
    why: z.array(z.enum(soilReasons)),
    others: z.array(id),
  })
  .nullable()

export const containerSchema = containerSummary.extend({
  heightMm: z.number().nullable(),
  hasDrainage: z.boolean().nullable(),
  soilMix: z.enum(soilMixes).nullable(),
  recipe: z.object({ id, name: z.string() }).nullable(),
  soil: z.string().nullable(),
  light: light.nullable(),
  pole: pole
    .extend({
      /** The days in use. Null when no date is wanted, or it doesn't need that. */
      days: z.record(z.enum(poleJobs), z.number().nullable()),
      /** The jobs someone chose for, a number or no date. Potluck's numbers are used for the rest. */
      own: z.array(z.enum(poleJobs)),
    })
    .nullable(),
  /** The plants in it now. */
  plants: z.array(plantSummary),
  lastWatering: careEntrySchema.nullable(),
  /** Null when it's empty. */
  next: nextCareSchema.nullable(),
})
export const containerDetailSchema = containerSchema.extend({
  /** Every plant that has been in it, newest first. */
  history: z.array(z.object({ id, plant: plantSummary, ...stay })),
  /** Newest first. */
  care: z.array(careEntrySchema),
})

export type Location = z.infer<typeof locationSchema>
export type LocationInput = z.infer<typeof locationInput>
export type Container = z.infer<typeof containerSchema>
export type ContainerSummary = z.infer<typeof containerSummary>
export type ContainerDetail = z.infer<typeof containerDetailSchema>
export type ContainerInput = z.infer<typeof containerInput>
export type RecipeInput = z.infer<typeof recipeInput>
export type Recipe = z.infer<typeof recipeSchema>
export type SupplyInput = z.infer<typeof supplyInput>
export type SupplyPatch = z.infer<typeof supplyPatch>
export type Supply = z.infer<typeof supplySchema>
export type TripInput = z.infer<typeof tripInput>
export type Trip = NonNullable<z.infer<typeof tripSchema>>
export type SitterInput = z.infer<typeof sitterInput>
export type Sit = z.infer<typeof sitSchema>
export type FreshSoilInput = z.infer<typeof freshSoilInput>
export type Destination = z.infer<typeof destination>
export type Propagation = z.infer<typeof propagation>
export type CuttingsInput = z.infer<typeof cuttingsInput>
export type PropagationPatch = z.infer<typeof propagationPatch>
export type ParentsInput = z.infer<typeof parentsInput>
export type PotUpInput = z.infer<typeof potUpInput>
export type EndingInput = z.infer<typeof endingInput>
export type Problem = z.infer<typeof problemSchema>
export type ProblemInput = z.infer<typeof problemInput>
export type ProblemEdit = z.infer<typeof problemEdit>
export type ProblemEnding = z.infer<typeof problemEnding>
export type NearbyInput = z.infer<typeof nearbyInput>
export type PlantEnding = EndingInput['how']
export type LossCause = (typeof lossCauses)[number]
export type Placement = z.infer<typeof placementSchema>
export type Plant = z.infer<typeof plantSchema>
export type PlantSummary = z.infer<typeof plantSummary>
export type Photo = z.infer<typeof photoSchema>
export type PlantDetail = z.infer<typeof plantDetailSchema>
export type PlantInput = z.infer<typeof plantInput>
export type ContainerPatch = z.infer<typeof containerPatch>
export type PlantPatch = z.infer<typeof plantPatch>
export type ScheduleKind = (typeof scheduleKinds)[number]
export type JobKind = (typeof jobKinds)[number]
export type Pole = NonNullable<Container['pole']>
export type PoleSchedulePatch = z.infer<typeof poleSchedulePatch>
export type ScheduleNumbers = z.infer<typeof numbers>
export type Schedule = z.infer<typeof scheduleSchema>
export type Follows = z.infer<typeof followsSchema>
export type SchedulePatch = z.infer<typeof schedulePatch>
export type GrowthInput = z.infer<typeof growthInput>
export type RoomSensors = z.infer<typeof roomSensorsSchema>
export type RoomSensorsInput = z.infer<typeof roomSensorsInput>
export type Season = z.infer<typeof seasonSchema>
export type Due = z.infer<typeof dueSchema>
/** The day to ask, which is later than the worked out one if someone put it off. */
export const askOn = ({ on, postponed }: Extract<Due, { on: string }>) =>
  postponed?.until && postponed.until > on ? postponed.until : on

export type NextCare = z.infer<typeof nextCareSchema>
export type CareEntry = z.infer<typeof careEntrySchema>
export type Already = z.infer<typeof alreadySchema>
export type CareKind = CareEntry['kind']
export type CareInput = z.infer<typeof careInput>
export type PlantCareInput = z.infer<typeof plantCareInput>
export type CarePatch = z.infer<typeof carePatch>
export type SoilCheckInput = z.infer<typeof soilCheckInput>
export type PostponeInput = z.infer<typeof postponeInput>
export type MoveInput = z.infer<typeof moveInput>
