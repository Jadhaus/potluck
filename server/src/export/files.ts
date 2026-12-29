import { houseplant, isGuideKey } from '@potluck/shared'
import type { CareEntry, Container, Photo, Placement, Plant } from '../generated/prisma/client.js'
import { toDay } from '../plants/serialize.js'
import { toCsv } from './csv.js'
import type { Everything } from './read.js'

/** GLAZED_CERAMIC as "Glazed ceramic". */
const words = (code: string | null) => code && code.charAt(0) + code.slice(1).toLowerCase().replaceAll('_', ' ')
const distanceWords = { BESIDE: 'Up to 3 feet', NEAR: '3 to 5 feet', AWAY: '5 to 10 feet', FAR: 'Over 10 feet' }
const day = (date: Date | null) => date && toDay(date)
const byId = <T extends { id: string }>(items: T[]) => new Map(items.map((item) => [item.id, item]))

/** A date column comes as midnight UTC. Written with a time, it could be read as the day before. */
const dayColumn = /On$|^until$/

export const toJson = (everything: Everything, exportedAt: Date) =>
  JSON.stringify(
    { exportedAt, ...everything },
    (key, value: unknown) => (dayColumn.test(key) && typeof value === 'string' ? value.slice(0, 10) : value),
    2,
  )

/** Names the same things the way the app does, for people to read. */
function namer({ Plant, Container, Location, Placement, Person }: Everything) {
  const plants = byId(Plant)
  const pots = byId(Container)
  const rooms = byId(Location)
  const people = byId(Person)

  const plant = (id: string | null) => {
    const found = plants.get(id ?? '')
    return found ? (found.nickname ?? found.species ?? 'Unnamed plant') : null
  }
  const plantsIn = (stays: Placement[]) => [...new Set(stays.map((stay) => stay.plantId))].map(plant).join(', ')
  const nowIn = (potId: string) =>
    plantsIn(Placement.filter((stay) => stay.containerId === potId && !stay.endedOn))
  const pot = (id: string | null) => {
    const found = pots.get(id ?? '')
    if (!found) return null
    const inside = nowIn(found.id)
    return found.name ?? (inside ? `Pot with ${inside}` : 'Empty pot')
  }
  const room = (id: string | null | undefined) => rooms.get(id ?? '')?.name ?? null
  return {
    plant,
    plantsIn,
    nowIn,
    pot,
    room,
    roomOf: (stay: Placement | undefined) => room(stay?.locationId ?? pots.get(stay?.containerId ?? '')?.locationId),
    person: (id: string | null) => people.get(id ?? '')?.name ?? null,
  }
}

const placeWords = { CONTAINER: 'Pot', WATER: 'Water', GROUND: 'Ground' }

/** The spreadsheets, by file name. */
export function toSpreadsheets(everything: Everything): Record<string, string> {
  const { Plant, Container, Placement, CareEntry, SoilCheck, MossPole, Schedule, PlantParent, Propagation } = everything
  const { SoilRecipe, SoilRecipePart, Supply, Problem, Treatment } = everything
  const name = namer(everything)

  const staysOf = new Map(Plant.map(({ id }) => [id, Placement.filter((stay) => stay.plantId === id)]))
  const now = (plant: Plant) => staysOf.get(plant.id)?.find((stay) => !stay.endedOn)
  const own = (plant: Plant, kind: 'WATER' | 'FERTILIZE') =>
    Schedule.find((row) => row.plantId === plant.id && row.kind === kind)
  const winter = (row: ReturnType<typeof own>) => (row?.pausesInWinter ? 'Paused' : row?.winterDays)
  const poles = new Map(MossPole.map((pole) => [pole.containerId, pole]))

  const cameFrom = (id: string) =>
    PlantParent.filter(({ childId }) => childId === id).map(({ parentId }) => name.plant(parentId)).join(', ')
  const plantOf = byId(Plant)

  /** The plants a pot's care counted for: the ones there that day, or else the first one it got. */
  const caredFor = ({ containerId, doneOn }: CareEntry) => {
    const stays = Placement.filter((stay) => stay.containerId === containerId)
    const then = stays.filter((stay) => stay.startedOn <= doneOn && (!stay.endedOn || stay.endedOn >= doneOn))
    if (then.length > 0) return name.plantsIn(then)
    const [first] = stays
    const before = first && doneOn < first.startedOn
    return name.plantsIn(
      before
        ? stays.filter(
            (stay) => +stay.startedOn === +first.startedOn && staysOf.get(stay.plantId)?.[0]?.id === stay.id,
          )
        : [],
    )
  }

  return {
    'plants.csv': toCsv<Plant>(Plant, {
      Name: ({ id }) => name.plant(id),
      Species: ({ species }) => species,
      'Care guide': ({ guide }) => (isGuideKey(guide) ? houseplant(guide)?.name : guide),
      Whose: ({ ownerId }) => name.person(ownerId) ?? 'Shared',
      Location: (plant) => name.roomOf(now(plant)),
      'Growing in': (plant) => {
        const stay = now(plant)
        return stay && placeWords[stay.kind]
      },
      Pot: (plant) => name.pot(now(plant)?.containerId ?? null),
      'There since': (plant) => day(now(plant)?.startedOn ?? null),
      'Grown from': ({ id }) => cameFrom(id),
      'What happened': ({ ending }) => words(ending),
      'Gone since': ({ endedOn }) => day(endedOn),
      'Likely cause': ({ endingCause }) => words(endingCause),
      'Notes on that': ({ endingNotes }) => endingNotes,
      'Own watering days': (plant) => own(plant, 'WATER')?.days,
      'Own watering days in winter': (plant) => winter(own(plant, 'WATER')),
      'Own fertilizer days': (plant) => own(plant, 'FERTILIZE')?.days,
      'Own fertilizer days in winter': (plant) => winter(own(plant, 'FERTILIZE')),
      'Plant ID': ({ id }) => id,
    }),
    'pots.csv': toCsv<Container>(Container, {
      Name: ({ id }) => name.pot(id),
      Plants: ({ id }) => name.nowIn(id),
      Location: ({ locationId }) => name.room(locationId),
      Type: ({ type }) => words(type),
      Material: ({ material }) => words(material),
      'Width (mm)': ({ diameterMm }) => diameterMm,
      'Height (mm)': ({ heightMm }) => heightMm,
      'Drainage holes': ({ hasDrainage }) => hasDrainage,
      Soil: ({ soilMix }) => words(soilMix),
      'Soil recipe': ({ recipeId }) => SoilRecipe.find(({ id }) => id === recipeId)?.name,
      'Soil notes': ({ soil }) => soil,
      'Window faces': ({ window }) => words(window),
      'Distance from window': ({ windowDistance }) => windowDistance && distanceWords[windowDistance],
      'Grow light hours': ({ growLightHours }) => growLightHours,
      'Moss pole': ({ id }) => poles.has(id),
      'Pole height (mm)': ({ id }) => poles.get(id)?.heightMm,
      'Pot ID': ({ id }) => id,
    }),
    'care.csv': toCsv<CareEntry>(CareEntry, {
      Date: ({ doneOn }) => day(doneOn),
      Care: ({ kind, customName }) => customName ?? words(kind),
      Plants: (entry) => (entry.plantId ? name.plant(entry.plantId) : caredFor(entry)),
      Pot: ({ containerId }) => name.pot(containerId),
      'Amount (ml)': ({ amountMl }) => amountMl,
      Notes: ({ notes }) => notes,
      By: ({ doneById }) => name.person(doneById),
      'With Claude': ({ source }) => source === 'ASSISTANT',
      'In Home Assistant': ({ source }) => source === 'HOME_ASSISTANT',
      'Pot ID': ({ containerId }) => containerId,
      'Plant ID': ({ plantId }) => plantId,
    }),
    'moves.csv': toCsv<Placement>(Placement, {
      Plant: ({ plantId }) => name.plant(plantId),
      From: ({ startedOn }) => day(startedOn),
      Until: ({ endedOn }) => day(endedOn),
      'Growing in': ({ kind }) => placeWords[kind],
      Pot: ({ containerId }) => name.pot(containerId),
      // A pot's own past locations aren't kept.
      'Location now': (stay) => name.roomOf(stay),
      'Plant ID': ({ plantId }) => plantId,
      'Pot ID': ({ containerId }) => containerId,
    }),
    'cuttings.csv': toCsv<Everything['Propagation'][number]>(Propagation, {
      Plant: ({ plantId }) => name.plant(plantId),
      'Grown from': ({ plantId }) => cameFrom(plantId),
      How: ({ method }) => words(method),
      'Rooted in': ({ medium }) => (medium === 'LECA' ? 'LECA' : words(medium)),
      Started: ({ startedOn }) => day(startedOn),
      'Roots showing': ({ rootedOn }) => day(rootedOn),
      'Ready to pot up': ({ readyOn }) => day(readyOn),
      'Potted up': ({ pottedOn }) => day(pottedOn),
      'What happened': ({ plantId }) => words(plantOf.get(plantId)?.ending ?? null),
      'Gone since': ({ plantId }) => day(plantOf.get(plantId)?.endedOn ?? null),
      'Plant ID': ({ plantId }) => plantId,
    }),
    'soil-recipes.csv': toCsv<Everything['SoilRecipe'][number]>(SoilRecipe, {
      Name: ({ name }) => name,
      'Dries like': ({ mix }) => words(mix),
      'What goes in': ({ id }) =>
        SoilRecipePart.filter(({ recipeId }) => recipeId === id).map(({ name, parts }) => `${parts} ${name}`).join(', '),
      Notes: ({ notes }) => notes,
      'Recipe ID': ({ id }) => id,
    }),
    'problems.csv': toCsv<Everything['Problem'][number]>(Problem, {
      Plant: ({ plantId }) => name.plant(plantId),
      Problem: (problem) => problem.name ?? words(problem.kind),
      Found: ({ foundOn }) => day(foundOn),
      Notes: ({ notes }) => notes,
      Treatment: ({ treatment }) => treatment,
      'Treated on': ({ id }) =>
        Treatment.filter(({ problemId }) => problemId === id).map(({ doneOn }) => day(doneOn)).join(', '),
      'Days between': ({ everyDays }) => everyDays,
      'Treatments planned': ({ times }) => times,
      'Kept apart': ({ apart }) => apart,
      'How it ended': ({ outcome }) => words(outcome),
      Ended: ({ endedOn }) => day(endedOn),
      'Plant ID': ({ plantId }) => plantId,
    }),
    'supplies.csv': toCsv<Everything['Supply'][number]>(Supply, {
      Name: ({ name }) => name,
      Kind: ({ kind }) => words(kind),
      Left: ({ level }) => ({ ENOUGH: 'Enough', LOW: 'Running low', OUT: 'None left' })[level],
      Notes: ({ notes }) => notes,
      'Supply ID': ({ id }) => id,
    }),
    'soil-checks.csv': toCsv<Everything['SoilCheck'][number]>(SoilCheck, {
      Date: ({ checkedOn }) => day(checkedOn),
      Pot: ({ containerId }) => name.pot(containerId),
      Soil: ({ soil }) => ({ DAMP: 'Still damp', RIGHT: 'Just right', DRY: 'Bone dry' })[soil],
      'Pot ID': ({ containerId }) => containerId,
    }),
  }
}

/** Such as "Basil 2026-03-05 (k3x9).webp", so they sort by plant and then by day. */
export function namePhotos(everything: Everything): (photo: Photo) => string {
  const name = namer(everything)
  return ({ id, plantId, takenOn }) => {
    // Without what some computer won't allow in a file's name.
    const plant = (name.plant(plantId) ?? '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
      .replace(/^[\s.]+/, '')
    return `photos/${[...plant].slice(0, 60).join('').trim()} ${toDay(takenOn)} (${id}).webp`
  }
}

export const readMe = (missing: string[]) =>
  `Everything in your Potluck
=========================

To read in a spreadsheet:
  plants.csv       each plant, and where it is now or what happened to it
  pots.csv         each pot
  care.csv         all care, oldest first
  moves.csv        where each plant has lived
  cuttings.csv     plants grown from another, and when they rooted
  problems.csv     pests and diseases, and their treatments
  soil-checks.csv  how the soil felt
  soil-recipes.csv the soil mixes you added, in parts
  supplies.csv     soil ingredients, fertilizer and what else you keep

photos/            every photo, as Potluck keeps it: up to 1600 pixels
potluck.json       all of the above and the rest, such as schedules, exactly as saved. For another app.

A name or note that starts with = + - or @ has a ' in front in the spreadsheets, so it
isn't run as a formula. potluck.json has it as you typed it.

Not in here: email addresses, daily reminders, and what Claude may do.

Potluck can't load this back in. To restore Potluck itself, use its nightly backups.
${missing.length > 0 ? `\nThese photos are missing, because Potluck couldn't find their files:\n${missing.map((file) => `  ${file}\n`).join('')}` : ''}`.replaceAll('\n', '\r\n')
