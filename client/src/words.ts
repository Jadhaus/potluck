import type { ContainerSummary, Location, Placement, PlantSummary } from '@potluck/shared'

const mmPerInch = 25.4

export const typeWords = {
  POT: 'Pot',
  HANGING_BASKET: 'Hanging basket',
  WINDOW_BOX: 'Window box',
  PLANTER: 'Planter',
  RAISED_BED: 'Raised bed',
  GLASS: 'Glass or jar',
  OTHER: 'Other',
} satisfies Record<ContainerSummary['type'], string>

export const materialWords = {
  TERRACOTTA: 'Terracotta',
  GLAZED_CERAMIC: 'Glazed ceramic',
  PLASTIC: 'Plastic',
  FABRIC: 'Fabric',
  WOOD: 'Wood',
  METAL: 'Metal',
  CONCRETE: 'Concrete',
  GLASS: 'Glass',
  OTHER: 'Other',
} satisfies Record<NonNullable<ContainerSummary['material']>, string>

export const inchesToMm = (inches: number) => Math.round(inches * mmPerInch)

/** For example "6-inch terracotta pot". */
export function describeContainer({ type, material, diameterMm }: ContainerSummary): string {
  const kind = type === 'OTHER' ? 'Container' : typeWords[type]
  const made = material && material !== 'OTHER' ? materialWords[material] : null
  const size = diameterMm ? `${Math.round((diameterMm / mmPerInch) * 10) / 10}-inch` : null
  const words = [size, made, kind].filter((word) => word !== null)
  return words.map((word, i) => (i === 0 ? word : word.toLowerCase())).join(' ')
}

export const containerName = (container: ContainerSummary) =>
  container.name ?? describeContainer(container)

export const plantName = (plant: PlantSummary) => plant.nickname ?? plant.species ?? 'Plant'

export const locationWords = ({ name, environment }: Location) =>
  environment === 'OUTDOOR' ? `${name} (outdoors)` : name

export function placementWords({ kind, container, location }: Placement): string {
  if (container) return containerName(container)
  const where = kind === 'WATER' ? 'In water' : 'In the ground'
  return location ? `${where}, ${locationWords(location)}` : where
}

/** Where a plant went, as in "Basil moved to water". */
export function towards({ kind, container }: Placement): string {
  if (container) return `to ${containerName(container)}`
  return kind === 'WATER' ? 'to water' : 'to the ground'
}

/** A YYYY-MM-DD day in the reader's own style, without shifting it by time zone. */
export const dayWords = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  })

/** Today where the person is, as YYYY-MM-DD. */
export function today(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
