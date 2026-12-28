import { askOn, poleJobs, type Due, type JobKind, type PoleJob } from '@potluck/shared'
import type { Database } from '../lib/database.js'
import { nextCare } from '../plants/next.js'
import type { Message } from './push.js'

/** A pot, or a plant with no pot, and what it needs. */
export interface Needy {
  name: string
  /** Null when it isn't set. */
  room: string | null
  jobs: JobKind[]
}

const mostNames = 4
const verbs = {
  WATER: 'water',
  FERTILIZE: 'fertilize',
  CHANGE_WATER: 'change the water for',
  WET_POLE: 'wet the pole',
  TIE_IN: 'tie in new growth',
  EXTEND_POLE: 'extend the pole',
} satisfies Record<JobKind, string>
const isPoleJob = (job: JobKind): job is PoleJob => poleJobs.some((one) => one === job)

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
    const care = list(first.jobs.filter((job) => !isPoleJob(job)).map((job) => verbs[job]))
    const pole = list(first.jobs.filter(isPoleJob).map((job) => verbs[job]))
    const title = care ? [`${care} ${first.name}`, pole].filter(Boolean).join(', ') : `${pole} for ${first.name}`
    return { title: capital(title), body: first.room ?? '' }
  }

  const fertilize = all.filter(({ jobs }) => jobs.includes('FERTILIZE')).length
  const water = all.filter(({ jobs }) => jobs.some((job) => job !== 'FERTILIZE' && !isPoleJob(job))).length
  const poles = all.filter(({ jobs }) => jobs.some(isPoleJob)).length
  const title = [
    water && `${water} to water`,
    fertilize && `${fertilize} to fertilize`,
    poles && `${poles} ${poles === 1 ? 'pole' : 'poles'} to care for`,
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

const isDue = (due: Due | null, day: string) => due !== null && due.on !== null && askOn(due) <= day

/**
 * What's on someone's Today on a day: their own plants and the shared ones. Care that's already
 * logged, by anyone, has moved the date, so it isn't here.
 */
export async function needsCare(database: Database, personId: string, day: string): Promise<Needy[]> {
  const [next, plants] = await Promise.all([
    nextCare(database),
    database.plant.findMany({
      orderBy: { createdAt: 'asc' },
      include: {
        owner: true,
        placements: {
          where: { endedOn: null },
          include: { location: true, container: { include: { location: true } } },
        },
      },
    }),
  ])
  const placed = plants.flatMap((plant) => {
    const [stay] = plant.placements
    return stay ? [{ plant, stay, at: stay.containerId ?? plant.id }] : []
  })

  return [...groupBy(placed, ({ at }) => at)].flatMap(([at, together]) => {
    // A pot is for everyone with a plant in it. A removed person's plants count as shared.
    const theirs = together.some(
      ({ plant: { owner } }) => !owner || owner.removedAt !== null || owner.id === personId,
    )
    const due = next.get(at)
    if (!theirs || !due) return []
    const { container, location, kind } = together[0]!.stay
    const jobs: JobKind[] = []
    if (isDue(due.water, day)) jobs.push(kind === 'WATER' ? 'CHANGE_WATER' : 'WATER')
    if (isDue(due.fertilizer, day)) jobs.push('FERTILIZE')
    jobs.push(...poleJobs.filter((job) => isDue(due.pole?.[job] ?? null, day)))
    if (jobs.length === 0) return []

    const [one, two] = together.map(({ plant }) => plant.nickname ?? plant.species ?? 'Plant')
    const inside = !two ? one! : together.length === 2 ? `${one} and ${two}` : `${one} and ${together.length - 1} more`
    return [{ name: container?.name ?? inside, room: (container ?? { location }).location?.name ?? null, jobs }]
  })
}
