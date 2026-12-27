import { z } from 'zod'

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

const containerFields = {
  name: text(100).nullable(),
  type: z.enum(containerTypes),
  material: z.enum(containerMaterials).nullable(),
  diameterMm: sizeMm.nullable(),
  heightMm: sizeMm.nullable(),
  hasDrainage: z.boolean().nullable(),
  soil: text(500).nullable(),
  hasMossPole: z.boolean(),
  locationId: id.nullable(),
}
export const containerPatch = z.strictObject(containerFields).partial()
export const containerInput = containerPatch.required({ type: true })

/** Where a plant goes: into a container, or into water or the ground. */
export const destination = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('CONTAINER'), containerId: id }),
  z.strictObject({ kind: z.literal('WATER'), locationId: id.nullable() }),
  z.strictObject({ kind: z.literal('GROUND'), locationId: id.nullable() }),
])

export const plantPatch = z
  .strictObject({ nickname: text(100).nullable(), species: text(200).nullable() })
  .partial()
export const moveInput = z.strictObject({ to: destination, on: day })
export const plantInput = z
  .strictObject({
    nickname: text(100).nullish(),
    species: text(200).nullish(),
    to: destination,
    on: day,
  })
  .refine((plant) => plant.nickname || plant.species, {
    message: 'Give the plant a nickname or a species.',
    path: ['nickname'],
  })

/** Care of a whole pot, which counts for every plant in it. */
export const potCare = ['WATER', 'FERTILIZE', 'FLUSH', 'FRESH_SOIL', 'ROTATE'] as const
/** Care of one plant. CUSTOM can be either. */
export const plantCare = ['PRUNE', 'CLEAN_LEAVES', 'MIST'] as const
export const careKinds = [...potCare, ...plantCare, 'CUSTOM'] as const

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
const careTarget = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('CONTAINER'), containerId: id }),
  z.strictObject({ kind: z.literal('PLANT'), plantId: id }),
])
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
})

// What the API returns.

export const locationSchema = z.object({
  id,
  name: z.string(),
  environment: z.enum(environments),
})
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
})
const stay = { startedOn: day, endedOn: day.nullable() }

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
})
export const plantDetailSchema = plantSchema.extend({
  /** Newest first, including where it is now. */
  history: z.array(placementSchema),
  /** Newest first: its own, and its pots' while it was in them. */
  care: z.array(careEntrySchema),
})
export const containerSchema = containerSummary.extend({
  heightMm: z.number().nullable(),
  hasDrainage: z.boolean().nullable(),
  soil: z.string().nullable(),
  hasMossPole: z.boolean(),
  /** The plants in it now. */
  plants: z.array(plantSummary),
  lastWatering: careEntrySchema.nullable(),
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
export type Destination = z.infer<typeof destination>
export type Placement = z.infer<typeof placementSchema>
export type Plant = z.infer<typeof plantSchema>
export type PlantSummary = z.infer<typeof plantSummary>
export type PlantDetail = z.infer<typeof plantDetailSchema>
export type PlantInput = z.infer<typeof plantInput>
export type ContainerPatch = z.infer<typeof containerPatch>
export type PlantPatch = z.infer<typeof plantPatch>
export type CareEntry = z.infer<typeof careEntrySchema>
export type CareKind = CareEntry['kind']
export type CareInput = z.infer<typeof careInput>
export type CarePatch = z.infer<typeof carePatch>
export type MoveInput = z.infer<typeof moveInput>
