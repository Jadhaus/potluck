import { askOn, poleJobs, type Due, type JobKind, type PoleJob } from '@potluck/shared'
import type { Database } from '../lib/database.js'
import { nextCare } from '../plants/next.js'
import { drynessOf, togetherInclude } from '../plants/serialize.js'
import { nextForProblem } from '../plants/treating.js'
import type { Message } from './push.js'

/** Once a pot was due and still damp, its soil needs a look before any water. */
type Job = JobKind | 'CHECK_SOIL' | 'TREAT' | 'LOOK_AGAIN'

/** A pot, or a plant with no pot, and what it needs. */
export interface Needy {
  /** What the care is logged on. */
  to: { kind: 'CONTAINER'; containerId: string } | { kind: 'PLANT'; plantId: string }
  name: string
  /** Null when it isn't set. */
  room: string | null
  jobs: Job[]
  /** How the soil should be before it's watered, if the guide says. */
  dryness?: string
}

const mostNames = 4
const verbs = {
  WATER: 'water',
  FERTILIZE: 'fertilize',
  CHANGE_WATER: 'change the water for',
  CHECK_SOIL: 'check the soil',
  WET_POLE: 'wet the pole',
  TIE_IN: 'tie in new growth',
  EXTEND_POLE: 'extend the pole',
  TREAT: 'treat',
  LOOK_AGAIN: 'look again at',
} satisfies Record<Job, string>
const isPoleJob = (job: Job): job is PoleJob => poleJobs.some((one) => one === job)

function groupBy<T, K>(items: T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>()
  for (const item of items) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item])
  return groups
}

const list = (words: string[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? '')
const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/** One notification for everything, however much there is. Null when nothing needs care. */
export function summaryWords(all: Needy[]): Message | null {
  const [first] = all
  if (!first) return null
  if (all.length === 1) {
    // Jobs that already say what they're done to can't also take the plant's name.
    const [others = [], care = []] = [true, false].map((other) =>
      first.jobs.filter((job) => (job === 'CHECK_SOIL' || isPoleJob(job)) === other).map((job) => verbs[job]),
    )
    const title = care.length
      ? [`${list(care)} ${first.name}`, list(others)].filter(Boolean).join(', ')
      : `${list(others)} for ${first.name}`
    return { title: capital(title), body: first.room ?? '' }
  }

  const fertilize = all.filter(({ jobs }) => jobs.includes('FERTILIZE')).length
  const water = all.filter(({ jobs }) => jobs.some((job) => job === 'WATER' || job === 'CHANGE_WATER')).length
  const check = all.filter(({ jobs }) => jobs.includes('CHECK_SOIL')).length
  const poles = all.filter(({ jobs }) => jobs.some(isPoleJob)).length
  const treat = all.filter(({ jobs }) => jobs.includes('TREAT')).length
  const look = all.filter(({ jobs }) => jobs.includes('LOOK_AGAIN')).length
  const title = [
    water && `${water} to water`,
    check && `${check} to check`,
    fertilize && `${fertilize} to fertilize`,
    poles && `${poles} ${poles === 1 ? 'pole' : 'poles'} to care for`,
    treat && `${treat} to treat`,
    look && `${look} to look at again`,
  ]
    .filter(Boolean)
    .join(', ')

  const rooms = groupBy(
    all.toSorted((a, b) => (a.room ?? '').localeCompare(b.room ?? '')),
    ({ room }) => room,
  )
  const names = (inside: Needy[]) => inside.map(({ name }) => name).join(', ')
  const body =
    all.length > mostNames
      ? [...rooms].map(([room, inside]) => `${room ?? 'No room set'} (${inside.length})`).join(', ')
      : [...rooms].map(([room, inside]) => (room ? `${room}: ${names(inside)}` : names(inside))).join('\n')
  return { title, body }
}

const nameOf = ({ nickname, species }: { nickname: string | null; species: string | null }) =>
  nickname ?? species ?? 'Plant'

const isDue = (due: Due | null, day: string) => due !== null && due.on !== null && askOn(due) <= day

/**
 * What's on someone's Today on a day: their own plants and the shared ones, or everyone's when it's
 * for nobody in particular. Care that's already logged, by anyone, has moved the date, so it isn't here.
 */
export async function needsCare(database: Database, personId: string | null, day: string): Promise<Needy[]> {
  const [next, plants] = await Promise.all([
    nextCare(database),
    database.plant.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        owner: true,
        problems: { where: { endedOn: null }, include: { treatments: { orderBy: { doneOn: 'desc' } } } },
        placements: {
          where: { endedOn: null },
          include: { location: true, container: { include: { location: true, placements: togetherInclude } } },
        },
        propagation: true,
      },
    }),
  ])
  const placed = plants.flatMap((plant) => {
    const [stay] = plant.placements
    return stay ? [{ plant, stay, at: stay.containerId ?? plant.id }] : []
  })

  return [...groupBy(placed, ({ at }) => at)].flatMap(([at, together]) => {
    // A pot is for everyone with a plant in it. A removed person's plants count as shared.
    const isTheirs = ({ plant: { owner } }: (typeof together)[number]) =>
      personId === null || !owner || owner.removedAt !== null || owner.id === personId
    if (!together.some(isTheirs)) return []
    const { container, location } = together[0]!.stay
    const room = (container ?? { location }).location?.name ?? null

    const due = next.get(at)
    const jobs: Job[] = []
    if (due && isDue(due.water, day)) {
      const stillDamp = due.water?.on && due.water.postponed?.damp
      jobs.push(stillDamp ? 'CHECK_SOIL' : due.fertilizer ? 'WATER' : 'CHANGE_WATER')
    }
    if (due && isDue(due.fertilizer, day)) jobs.push('FERTILIZE')
    jobs.push(...poleJobs.filter((job) => isDue(due?.pole?.[job] ?? null, day)))

    // A treatment is for one plant, so in a shared pot it's a line of its own.
    const treated = together.filter(isTheirs).flatMap(({ plant }): Needy[] => {
      const needed = plant.problems.flatMap((problem) => {
        const step = nextForProblem(problem)
        return step && step.on <= day ? [step.job === 'TREAT' ? ('TREAT' as const) : ('LOOK_AGAIN' as const)] : []
      })
      return needed.length > 0 ? [{ to: { kind: 'PLANT', plantId: plant.id }, name: nameOf(plant), room, jobs: [...new Set(needed)] }] : []
    })
    if (together.length === 1) jobs.push(...treated.splice(0).flatMap((one) => one.jobs))
    if (jobs.length === 0) return treated

    const [one, two] = together.map(({ plant }) => nameOf(plant))
    const inside = !two ? one! : together.length === 2 ? `${one} and ${two}` : `${one} and ${together.length - 1} more`
    const to = container
      ? { kind: 'CONTAINER' as const, containerId: container.id }
      : { kind: 'PLANT' as const, plantId: at }
    // In a shared pot, the plant that needs it first says how the soil should feel.
    const water = due?.fertilizer ? due.water : undefined
    const thirsty = water?.on ? together.find(({ plant }) => plant.id === water.plantId) : undefined
    const dryness = thirsty && water?.on ? drynessOf(thirsty.plant, thirsty.stay, water.winterNow) : undefined
    return [{ to, name: container?.name ?? inside, room, jobs, dryness }, ...treated]
  })
}
