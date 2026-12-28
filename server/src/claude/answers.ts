import {
  askOn,
  cuttingDryness,
  fitRules,
  houseplant,
  mediumGuide,
  problemOf,
  poleGuide,
  poleJobs,
  safetyOf,
  type Already,
  type CareEntry,
  type Container,
  type Due,
  type JobKind,
  type Plant,
  type PlantSummary,
  type PoleJob,
  type SafetyFor,
} from '@potluck/shared'

/** Today where the server is, which TZ sets. */
export function today(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const nameOf = (plant: PlantSummary) => plant.nickname ?? plant.species ?? 'Unnamed plant'

/** One thing that gets watered: a pot and everything in it, or a plant with no pot. */
export interface Place {
  kind: 'CONTAINER' | 'PLANT'
  id: string
  name: string
  room: Container['location']
  plants: Plant[]
  pot: Container | null
  next: Plant['next']
  lastWatering: CareEntry | null
}

export function listPlaces(containers: Container[], plants: Plant[]): Place[] {
  const pots = containers.map((pot): Place => {
    const inside = plants.filter((plant) => plant.placement?.container?.id === pot.id)
    const name = pot.name ?? (inside.length > 0 ? `Pot with ${inside.map(nameOf).join(', ')}` : 'Empty pot')
    const { id, location: room, next, lastWatering } = pot
    return { kind: 'CONTAINER', id, name, room, plants: inside, pot, next, lastWatering }
  })
  const potless = plants
    .filter((plant) => !plant.placement?.container)
    .map((plant): Place => {
      const { id, placement, next, lastWatering } = plant
      const room = placement?.location ?? null
      return { kind: 'PLANT', id, name: nameOf(plant), room, plants: [plant], pot: null, next, lastWatering }
    })
  return [...pots, ...potless]
}

/** Each job a place has, with its date or why there's none. */
export function jobsOf({ next }: Place): { job: JobKind; due: Due }[] {
  if (!next) return []
  const { water, fertilizer, pole } = next
  return [
    { job: fertilizer ? 'WATER' : 'CHANGE_WATER', due: water },
    ...(fertilizer ? [{ job: 'FERTILIZE' as const, due: fertilizer }] : []),
    // A pole that doesn't hold water has no number for wetting it, because it doesn't need it.
    ...(pole ? poleJobs : []).flatMap((job) => {
      const due = pole?.[job]
      return due && !(due.on === null && due.why === 'NO_NUMBER') ? [{ job, due }] : []
    }),
  ]
}

/** A pot that was due and still damp needs its soil checked, not water. */
export const jobName = (job: JobKind, due: Due) =>
  job === 'WATER' && due.on !== null && due.postponed?.damp ? 'CHECK_SOIL' : job

const noDateWords = {
  OUTDOORS: "It's outdoors, where Potluck can't see the weather, so it gives no dates",
  NO_NUMBER: 'Nobody has said how often, and the care guide has no days for it',
  NEVER_DONE: "It has never been logged, so there's nothing to count from",
  NO_SEASON: "Nobody has told Potluck when it's winter",
  PAUSED: 'Paused for winter',
  NOT_WANTED: 'Someone chose to have no dates for this',
}

const isPoleJob = (job: JobKind): job is PoleJob => poleJobs.some((one) => one === job)

/** Everything a date was worked out from, so Claude can say why without guessing. */
export function explain(due: Due, job: JobKind, { plants, pot }: Place) {
  if (due.on === null) return { day: null, why: noDateWords[due.why] }
  const plant = plants.find(({ id }) => id === due.plantId)
  const entry = plant?.guide ? houseplant(plant.guide) : undefined
  const byGuide = !isPoleJob(job) && plant?.follows[job] === 'GUIDE'
  const medium = !isPoleJob(job) && plant?.follows[job] === 'MEDIUM' ? plant.propagation?.medium : undefined
  // Whoever's number it is, a cutting's soil is judged as a cutting's.
  const growing = plant?.follows.FERTILIZE === 'MEDIUM'
  const byPotluck = isPoleJob(job) && !pot?.pole?.own.includes(job)
  return {
    day: askOn(due),
    countedFrom: due.last,
    everyDays: due.numbers.days,
    winterEveryDays: due.numbers.winterDays,
    pausesInWinter: due.numbers.pausesInWinter,
    seasonUsed: due.season,
    newGrowth: plant?.growth?.answer ?? undefined,
    pausedNow: due.paused,
    numbersFrom: byGuide
      ? `Potluck's care guide for ${entry?.name}`
      : byPotluck
        ? `Potluck's estimate. ${poleGuide[job].note}`
        : medium
          ? `What it's growing roots in. ${mediumGuide[medium]?.note ?? ''}`.trim()
          : 'Set by someone here',
    // In a shared pot, the plant that needs it first sets the date.
    forPlant: plants.length > 1 && plant ? nameOf(plant) : undefined,
    plantsNotCounted: due.uncounted.length
      ? plants.filter(({ id }) => due.uncounted.includes(id)).map(nameOf)
      : undefined,
    dayWithoutPotSoilAndLight: due.usual ?? undefined,
    changedBy: due.usual && plant?.fit?.by.length
      ? plant.fit.by.map(({ rule, times }) => ({
          what: rule,
          effect: times < 1 ? 'sooner' : 'later',
          note: `Potluck's estimate. ${fitRules[rule].note}`,
        }))
      : undefined,
    soilChecks:
      due.usual && plant?.fit?.learned
        ? `Checking this pot's soil made the wait ${plant.fit.learned > 0 ? 'longer' : 'shorter'}, by about ${Math.abs(plant.fit.learned) * 10}%`
        : undefined,
    postponed: due.postponed
      ? due.postponed.damp
        ? `The soil was still damp on ${due.postponed.on}, so check it again on ${due.postponed.until}`
        : due.postponed.until
        ? `Put off on ${due.postponed.on} until ${due.postponed.until}`
        : `Skipped on ${due.postponed.on}, so it counts from then`
      : undefined,
    checkFirst:
      job === 'WATER' && growing
        ? `Water if ${cuttingDryness.when}`
        : job === 'WATER' && entry
        ? `Water if ${((due.winterNow && entry.winterDryness) || entry.dryness).when}`
        : undefined,
    strength: job === 'FERTILIZE' && byGuide ? entry?.strength?.amount : undefined,
  }
}

const treatmentJobs = { TREAT: 'Treat it', CHECK: "See if it's gone" }

/** Pests and diseases it has now. */
const openProblems = ({ problems }: Plant) =>
  problems
    .filter(({ ended }) => !ended)
    .map(({ kind, name, on, treatment, treatments, times, apart, next }) => ({
      problem: problemOf(kind)?.name ?? name ?? 'Not known',
      foundOn: on,
      treatment: treatment ?? undefined,
      treated: `${treatments.length} of ${times} planned`,
      lastTreated: treatments[0]?.on,
      keptApart: apart,
      next: next ? { job: treatmentJobs[next.job], day: next.on } : undefined,
    }))

/** Treatments and checks for pests and diseases up to a day, soonest first. */
export const treatmentsDue = (places: Place[], last: string) =>
  places
    .flatMap(({ plants, room }) =>
      plants.flatMap((plant) =>
        openProblems(plant)
          .filter(({ next }) => next && next.day <= last)
          .map((problem) => ({ plantId: plant.id, name: nameOf(plant), room: room?.name, ...problem })),
      ),
    )
    .sort((a, b) => String(a.next?.day).localeCompare(String(b.next?.day)))

export const toPlantAnswer = (plant: Plant) => ({
  plantId: plant.id,
  problems: plant.problems.some(({ ended }) => !ended) ? openProblems(plant) : undefined,
  name: nameOf(plant),
  species: plant.species ?? undefined,
  careGuide: plant.guide ?? undefined,
  owner: plant.owner?.name ?? 'shared',
  cutting: plant.propagation ?? undefined,
  grownFrom: plant.parents.length
    ? plant.parents.map((parent) => ({ plantId: parent.id, name: nameOf(parent) }))
    : undefined,
  gone: plant.ended ?? undefined,
})

export function toCareAnswer(entry: CareEntry) {
  const { id, kind, on, amountMl, customName, notes, by, withClaude, container } = entry
  return {
    careId: id,
    did: customName ?? kind,
    on,
    amountMl: amountMl ?? undefined,
    notes: notes ?? undefined,
    by: by?.name,
    withClaude: withClaude || undefined,
    potId: container?.id,
  }
}

/** Who it can harm. For one plant, with where that came from. */
function toSafetyAnswer(plant: Plant, who: SafetyFor) {
  const safety = safetyOf(plant, who)
  return {
    is: safety.is,
    from: safety.is === 'UNKNOWN' ? undefined : safety.sources.map(({ name, url }) => `${name}: ${url}`),
    workedOut: (safety.is !== 'UNKNOWN' && safety.basis !== 'SOURCE') || undefined,
    note: safety.note,
  }
}
export const toSafety = (plant: Plant) => ({
  people: toSafetyAnswer(plant, 'people'),
  catsAndDogs: toSafetyAnswer(plant, 'pets'),
})

export const toPlaceAnswer = (place: Place) => ({
  ...(place.kind === 'CONTAINER' ? { potId: place.id } : { inPot: false }),
  name: place.name,
  room: place.room?.name,
  outdoors: place.room?.environment === 'OUTDOOR' || undefined,
  plants: place.plants.map((plant) => ({
    ...toPlantAnswer(plant),
    safety: { people: safetyOf(plant, 'people').is, catsAndDogs: safetyOf(plant, 'pets').is },
  })),
  lastWatered: place.lastWatering?.on,
  next: jobsOf(place).map(({ job, due }) => ({ job: jobName(job, due), day: due.on === null ? null : askOn(due) })),
})

/** Tells Claude what's there, and that logging it again needs the person. */
export function alreadyDone(already: Already): string {
  const done = already.map(
    ({ to, entry }) =>
      `${to}: ${entry.kind} on ${entry.on} by ${entry.by?.name ?? 'someone'} (careId ${entry.id})`,
  )
  return `Nothing was saved, because this was already done that day. ${done.join('; ')}. Doing it twice can harm a plant. Tell the person who did it, and ask. Only if they say to log it again, repeat this with those careIds in "seen".`
}
