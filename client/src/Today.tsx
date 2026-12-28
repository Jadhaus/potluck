import { askOn, poleJobs, type CareEntry, type Container, type Due, type JobKind } from '@potluck/shared'
import { useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { api, ApiError, type Everything } from './api'
import { target, type Subject } from './care'
import type { Saved } from './forms'
import { listItems, onlyPlant, type Item } from './LogRoom'
import { belongs, ChooseMine, savedWhose, saveWhose, useSharing, whoseWords, type Whose } from './owners'
import type { Panel } from './Panel'
import { latestPhoto, needsPhoto } from './photos'
import { Icon, Plate, poleLooks } from './pictures'
import { isReady, listSteps, problemName, problemStatus, Treatments } from './Problems'
import { poleJobsOf, taskWords } from './schedule'
import { leavingSoon, listBefore } from './trip'
import { Button, card, Chip, Chips, Fold, GoRow, wholeRow } from './ui'
import { agoWords, careStatus, careWords, lowerFirst, nameAll, plantName, plantsIn, potFacts, today } from './words'

type Dated = Extract<Due, { on: string }>

/** One job on one pot, or on a plant with no pot. */
export interface Task {
  key: string
  item: Item
  job: JobKind
  due: Dated
}

const dayMs = 24 * 60 * 60 * 1000
const soonDays = 7

/** In a row, from top to bottom. */
export const jobOrder: JobKind[] = ['WATER', 'CHANGE_WATER', 'WET_POLE', 'FERTILIZE', 'TIE_IN', 'EXTEND_POLE']

const nextOf = ({ of }: Item) => ('pot' in of ? of.pot.next : of.plant.next)

/** Every job with a date. */
export function listTasks(items: Item[]): Task[] {
  return items.flatMap((item) => {
    const next = nextOf(item)
    if (!next) return []
    const { water, fertilizer } = next
    const jobs: [JobKind, Due | null][] = [
      [fertilizer ? 'WATER' : 'CHANGE_WATER', water],
      ['FERTILIZE', fertilizer],
      ...poleJobsOf(next).map(({ job, due }): [JobKind, Due] => [job, due]),
    ]
    return jobs.flatMap(([job, due]) => {
      if (!due || due.on === null) return []
      // Watered from Plants a moment ago, so this date is out of date.
      const { lastWatering } = item
      const wateredToday = lastWatering?.on === today() && due.last < today()
      if ((job === 'WATER' || job === 'CHANGE_WATER') && wateredToday) return []
      return [{ key: `${item.id} ${job}`, item, job, due }]
    })
  })
}

/** What has no watering date, and why. */
export const listUndated = (items: Item[]) =>
  items.flatMap((item) => {
    const water = nextOf(item)?.water
    if (!water || water.on !== null || water.why === 'NOT_WANTED') return []
    const words = {
      OUTDOORS: "Outdoors, where Potluck can't see the weather",
      NO_NUMBER: 'Set how often it needs water',
      NEVER_DONE: 'Log when it was last watered',
      NO_SEASON: "Set when it's winter",
      PAUSED: '',
    }[water.why]
    return [{ item, words }]
  })

type Tick = { task: Task; entryId?: string }

/**
 * Jobs ticked on Today. They stay in the list, ticked, so nothing moves under someone's thumb
 * and a second tap undoes the first. `refresh` never fails.
 */
export function useTicks(
  refresh: () => Promise<void>,
  say: (saved: Saved) => void,
  /** Someone else did it first, and this list didn't know. */
  onAlready: (of: Subject, entry: CareEntry) => void,
) {
  const [ticks, setTicks] = useState<Record<string, Tick>>({})
  const [troubles, setTroubles] = useState<Record<string, string>>({})
  const busy = useRef(new Set<string>())

  const drop = (key: string) =>
    setTicks((now) => Object.fromEntries(Object.entries(now).filter(([other]) => other !== key)))

  async function run(key: string, action: () => Promise<void>) {
    if (busy.current.has(key)) return
    busy.current.add(key)
    setTroubles((now) => ({ ...now, [key]: '' }))
    try {
      await action()
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Try again.'
      setTroubles((now) => ({ ...now, [key]: `Not saved. ${message}` }))
    } finally {
      busy.current.delete(key)
    }
  }

  function toggle(task: Task) {
    const { key, item, job } = task
    const entryId = ticks[key]?.entryId
    return run(key, async () => {
      if (entryId) {
        await api.removeCare(entryId)
        await refresh()
        drop(key)
        say({ id: undefined, message: `${item.name}: undone.` })
        return
      }
      setTicks((now) => ({ ...now, [key]: { task } }))
      try {
        // Fresh water is logged as watering. Everything else goes by its own name.
        const kind = job === 'CHANGE_WATER' ? 'WATER' : job
        const [entry] = await api.logCare({ to: [target(item.of)], kinds: [kind], on: today() })
        setTicks((now) => ({ ...now, [key]: { task, entryId: entry?.id } }))
      } catch (err) {
        drop(key)
        const already = err instanceof ApiError && err.already?.[0]
        if (already) return onAlready(item.of, already.entry)
        throw err
      }
      say({ id: undefined, message: `${doneTo(item.name, job)}.` })
      void refresh()
    })
  }

  const bringBack = (task: Task) =>
    run(task.key, async () => {
      const { postponed } = task.due
      if (postponed) await (postponed.damp ? api.removeSoilCheck : api.bringBack)(postponed.id)
      await refresh()
      say({ id: undefined, message: `${task.item.name} is back in the list.` })
      // Its button is gone, so go to where the job is now.
      document.getElementById(task.item.id)?.focus()
    })

  /** After a full reload, what's done is in the new list. Anything still saving stays. */
  const settle = () =>
    setTicks((now) => Object.fromEntries(Object.entries(now).filter(([, tick]) => !tick.entryId)))

  return { ticks, troubles, toggle, bringBack, settle }
}

export const doneWords = {
  WATER: 'watered',
  FERTILIZE: 'fertilized',
  CHANGE_WATER: 'given fresh water',
  WET_POLE: 'moss pole wetted',
  TIE_IN: 'new growth tied in',
  EXTEND_POLE: 'moss pole extended',
} satisfies Record<JobKind, string>

const isPoleJob = (job: JobKind) => poleJobs.some((one) => one === job)
/** "Basil watered", or "Basil: moss pole wetted". */
export const doneTo = (name: string, job: JobKind) => `${name}${isPoleJob(job) ? ':' : ''} ${doneWords[job]}`

export const looks = {
  WATER: { icon: 'water', look: 'bg-tag-water text-tag-water-ink' },
  CHANGE_WATER: { icon: 'water', look: 'bg-tag-water text-tag-water-ink' },
  FERTILIZE: { icon: 'fertilize', look: 'bg-tag-fertilize text-tag-fertilize-ink' },
  ...poleLooks,
} as const
export const checkLook = { icon: 'check', look: 'bg-tag-check text-tag-check-ink' } as const

/** It was due and still damp, so this asks a question instead of offering a tick. */
export const isCheck = ({ due }: Task) => due.postponed?.damp === true

/** Everything in the pot, or just the plant if it has none. */
export const togetherIn = ({ id, of }: Item, { plants }: Everything) =>
  'pot' in of ? plantsIn(id, plants) : [of.plant]

/** The same details its row opens in Plants. */
export function detailsOf({ of }: Item, { plants }: Everything): Panel {
  const plant = onlyPlant(of, plants)
  if (plant) return { show: 'plant', plant }
  return { show: 'pot', pot: (of as { pot: Container }).pot }
}

/** What helps someone find it, for its sheet. */
export const itemFacts = ({ of, inside, room }: Item, { plants }: Everything): string[] =>
  ('pot' in of
    ? [...potFacts(of.pot, plants), inside]
    : [
        of.plant.nickname && of.plant.species,
        of.plant.placement?.kind === 'WATER' ? 'In water' : 'In the ground',
        room?.name,
      ]
  ).filter((fact): fact is string => Boolean(fact))

export function Today(props: {
  everything: Everything
  ticks: ReturnType<typeof useTicks>
  open: (event: MouseEvent<HTMLElement>, panel: Panel) => void
  refresh: () => Promise<void>
  say: (saved: Saved) => void
}) {
  const { everything, open, refresh, say } = props
  const { ticks, troubles, toggle, bringBack } = props.ticks
  const sharing = useSharing()
  const [chosen, setChosen] = useState(savedWhose)
  const whose = sharing ? chosen : 'ALL'
  const isTheirs = (item: Item) =>
    !sharing || belongs(togetherIn(item, everything), whose, sharing.me)
  const all = listItems(everything)
  const items = all.filter(isTheirs)
  const tasks = listTasks(items)
  const day = today()
  const soon = new Date(Date.parse(day) + soonDays * dayMs).toISOString().slice(0, 10)

  // What was ticked stays where it was, even once the new list no longer has it.
  const ticked = Object.values(ticks)
    .map(({ task }) => task)
    .filter(({ item }) => items.some(({ id }) => id === item.id))
  const now = [
    ...tasks.filter(({ key, due }) => !ticks[key] && askOn(due) <= day),
    ...ticked,
  ]
  const steps = listSteps(everything.plants)
  const mySteps = steps.filter(({ plant }) => !sharing || belongs([plant], whose, sharing.me))
  const toTreat = mySteps.filter(isReady).length
  const soonSteps = mySteps
    .filter((step) => !step.done && !isReady(step) && (step.problem.next?.on ?? '') <= soon)
    .sort((a, b) => (a.problem.next?.on ?? '').localeCompare(b.problem.next?.on ?? ''))
  const walk = now.filter(({ key }) => !ticks[key]).length
  const left = walk + toTreat
  // Said out loud, so a shorter list never hides that something else needs care.
  const elsewhere =
    listTasks(all).filter(({ key, due }) => !ticks[key] && askOn(due) <= day).length +
    steps.filter(isReady).length -
    left
  const noneMine = whose === 'MINE' && items.length === 0
  const next = tasks
    .filter(({ key, due }) => !ticks[key] && askOn(due) > day)
    .filter(({ due }) => askOn(due) <= soon || due.postponed?.on === day)
    .sort((a, b) => askOn(a.due).localeCompare(askOn(b.due)))

  const done = items.flatMap((item) => {
    const next = nextOf(item)
    const fertilizer = next?.fertilizer
    const jobs = [
      item.lastWatering?.on === day && !ticks[`${item.id} WATER`] && !ticks[`${item.id} CHANGE_WATER`] && 'Watered',
      fertilizer?.on &&
        fertilizer.last === day &&
        // Skipping counts from today too, but nothing was done.
        !(fertilizer.postponed && !fertilizer.postponed.until) &&
        !ticks[`${item.id} FERTILIZE`] &&
        'Fertilized',
      ...(next ? poleJobsOf(next) : []).map(
        ({ job, due }) =>
          'pot' in item.of &&
          due.on !== null &&
          due.last === day &&
          // It counts from the day the pole was added too.
          item.of.pot.pole?.addedOn !== day &&
          !(due.postponed && !due.postponed.until) &&
          !ticks[`${item.id} ${job}`] &&
          careWords[job],
      ),
    ].filter((job) => typeof job === 'string')
    const words = jobs.map((job, i) => (i === 0 ? job : lowerFirst(job)))
    return words.length > 0 ? [{ item, words: new Intl.ListFormat('en').format(words) }] : []
  })

  const undated = listUndated(items)
  // For everyone's plants, because everyone is leaving.
  const beforeTrip = leavingSoon(everything.trip) ? listBefore(everything).length : 0

  const names = nameAll(everything)
  const unseen = everything.plants.filter(
    (plant) => needsPhoto(plant) && (!sharing || belongs([plant], whose, sharing.me)),
  )

  // By room, so nobody walks back and forth.
  const waking = [...everything.locations.map(({ id }) => id), undefined].flatMap((room) =>
    everything.plants.filter(
      (plant) =>
        plant.growth?.ask &&
        plant.placement?.location?.id === room &&
        (!sharing || belongs([plant], whose, sharing.me)),
    ),
  )

  const rooms = [...everything.locations.map(({ id, name }) => ({ id, name })), { id: '', name: 'No room set' }]
    .map((room) => {
      const here = now.filter(({ item }) => (item.room?.id ?? '') === room.id)
      const ids = [...new Set(items.map(({ id }) => id))].filter((id) =>
        here.some(({ item }) => item.id === id),
      )
      const rows = ids.map((id) => here.filter(({ item }) => item.id === id))
      // The same order each time, so ticking one never moves another.
      return {
        ...room,
        rows: rows.map((jobs) => jobs.sort((a, b) => jobOrder.indexOf(a.job) - jobOrder.indexOf(b.job))),
      }
    })
    .filter(({ rows }) => rows.length > 0)

  const details = (item: Item) => detailsOf(item, everything)

  const taskLine = (task: Task) => {
    const { key, item, job, due } = task
    const isDone = key in ticks
    const { verb, more } = taskWords(due, job, togetherIn(item, everything))
    const { icon, look } = isCheck(task) ? checkLook : looks[job]
    return (
      <p key={key} className="flex min-h-11 items-center gap-1.5 text-[0.9375rem] leading-[1.3]">
        <span className={`grid size-6 shrink-0 place-items-center rounded-full ${look}`}>
          <Icon of={icon} className="size-[15px]" />
        </span>
        {isDone ? (
          <span className="text-muted">Done. Tap again to undo.</span>
        ) : (
          <span className="text-balance">
            <span className="font-semibold">{verb}</span>
            <span className="text-muted">{more}</span>
          </span>
        )}
      </p>
    )
  }

  const tick = (task: Task) => {
    const { key, item, job } = task
    const isDone = key in ticks
    if (isCheck(task) && !isDone) {
      return (
        <span key={key} className="pointer-events-none grid size-11 place-items-center text-muted">
          <Icon of="more" className="size-5" />
        </span>
      )
    }
    return (
      <button
        key={key}
        type="button"
        aria-pressed={isDone}
        aria-label={doneTo(item.name, job)}
        className="group grid size-11 place-items-center rounded-full"
        onClick={() => void toggle(task)}
      >
        <span
          className={`grid size-[34px] place-items-center rounded-full border-2 ${
            isDone
              ? 'border-accent bg-action text-action-ink'
              : 'border-muted text-transparent group-hover:bg-soft'
          }`}
        >
          <Icon of="tick" className="size-5" />
        </span>
      </button>
    )
  }

  const row = (jobs: Task[]) => {
    const { item } = jobs[0]!
    const { id, of, name, short } = item
    const [first, ...others] = jobs.filter(({ key }) => !(key in ticks))
    return (
      <li key={id} className="py-2.5">
        <div className="relative flex items-center gap-3">
          <Plate
            of={'pot' in of ? 'pot' : 'plant'}
            id={id}
            photo={latestPhoto(togetherIn(item, everything))}
          />
          <div className="min-w-0 flex-1 wrap-anywhere">
            <h3 className="text-lg leading-[1.2]">
              <button
                type="button"
                id={id}
                aria-label={name}
                className={wholeRow}
                onClick={(event) =>
                  open(event, first ? { show: 'job', tasks: [first, ...others] } : details(item))
                }
              >
                {short.name}
              </button>
            </h3>
            {short.extra && <p className="text-[0.9375rem] text-muted">{short.extra}</p>}
            {jobs.map(taskLine)}
          </div>
          <div className="relative grid shrink-0 self-end">{jobs.map(tick)}</div>
        </div>
        {jobs.map(
          ({ key }) =>
            troubles[key] && (
              <p key={key} role="alert" className="font-semibold text-warning">
                {troubles[key]}
              </p>
            ),
        )}
      </li>
    )
  }

  const small = (key: string, item: Item, words: string, more?: { action?: ReactNode; trouble?: string }) => (
    <li key={key} className="py-1.5">
      <div className="relative flex min-h-11 items-center gap-3">
        <div className="min-w-0 flex-1 wrap-anywhere">
          <button
            type="button"
            aria-label={`${item.name}: ${words}`}
            className={`font-semibold ${wholeRow}`}
            onClick={(event) => open(event, details(item))}
          >
            {item.short.name}
          </button>
          <p className="text-[0.9375rem] text-muted">
            {[words, item.short.extra, item.room?.name].filter(Boolean).join('\u00a0· ')}
          </p>
        </div>
        {more?.action ?? <Icon of="more" className="size-5 shrink-0 text-muted" />}
      </div>
      {more?.trouble && (
        <p role="alert" className="font-semibold text-warning">
          {more.trouble}
        </p>
      )}
    </li>
  )
  const list = 'divide-y divide-line'

  const whoseChip = (value: Whose) => (
    <Chip
      key={value}
      pressed={whose === value}
      onClick={() => {
        saveWhose(value)
        setChosen(value)
      }}
    >
      {whoseWords[value]}
    </Chip>
  )

  return (
    <>
      {sharing && (
        <div className="-mt-3 min-w-0">
          <Chips label="Show whose plants">{(['ALL', 'MINE', 'SHARED'] as const).map(whoseChip)}</Chips>
        </div>
      )}
      <div className={`${sharing ? '-mt-3' : '-mt-4'} flex flex-wrap items-center gap-x-3 gap-y-2`}>
      <p aria-live="polite" className="min-w-0 flex-1 text-muted">
        {left > 0
          ? `${left} to do${elsewhere > 0 ? '.' : ''}`
          : ticked.length + mySteps.filter(({ done }) => done).length > 0
            ? 'All done for now.'
            : next.length + soonSteps.length > 0
            ? "Nothing to do now. Here's what's next."
            : 'Nothing to do now.'}
        {elsewhere > 0 && ` ${elsewhere} more under All.`}
      </p>
      {walk > 1 && (
        <Button
          onClick={(event) =>
            open(event, { show: 'round', round: { whose, walked: [], skipped: [], logged: 0 } })
          }
        >
          Start a round
        </Button>
      )}
      </div>

      {rooms.map((room) => {
        const dry = room.rows
          .flat()
          .filter((task) => task.job === 'WATER' && !(task.key in ticks) && !isCheck(task))
          .map(({ item }) => item.id)
        return (
          <section key={room.id} aria-labelledby={`room-${room.id}`} className="grid gap-1">
            <div className="flex min-h-11 items-center gap-3">
              <h2
                id={`room-${room.id}`}
                className="min-w-0 flex-1 text-[1.375rem] leading-[1.15] wrap-anywhere"
              >
                {room.name}
              </h2>
              {dry.length > 1 && (
                <Button
                  look="quiet"
                  aria-label={`Log room: ${room.name}`}
                  onClick={(event) =>
                    open(event, { show: 'log-room', room: { roomId: room.id, due: dry } })
                  }
                >
                  Log room
                </Button>
              )}
            </div>
            <ul className={`${card} ${list} py-0`}>{room.rows.map(row)}</ul>
          </section>
        )
      })}

      <Treatments
        steps={mySteps.filter((step) => step.done || isReady(step))}
        everything={everything}
        open={open}
        refresh={refresh}
        say={say}
      />

      {next.length + soonSteps.length + done.length + undated.length + unseen.length + waking.length + beforeTrip > 0 && (
        <div className={`${card} ${list} py-0`}>
          {beforeTrip > 0 && (
            <GoRow
              title="Before you leave"
              value={`${beforeTrip} to water`}
              onClick={(event) => open(event, { show: 'trip' })}
            />
          )}
          {next.length + soonSteps.length > 0 && (
            <Fold
              as="h2"
              key={`next ${now.length + toTreat === 0}`}
              title="Coming up"
              value={next.length + soonSteps.length}
              open={now.length + toTreat === 0}
            >
              <ul className={list}>
                {next.map((task) => {
                  const { key, item, job, due } = task
                  const { postponed } = due
                  const why = postponed && !postponed.damp && (postponed.until ? ', put off' : ', skipped this time')
                  return small(key, item, careStatus(due, job) + (why || ''), {
                    action: postponed && (
                      <Button
                        look="quiet"
                        className="relative"
                        aria-label={`Bring back ${item.name}, ${lowerFirst(taskWords(due, job, []).verb)}`}
                        onClick={() => void bringBack(task)}
                      >
                        Bring back
                      </Button>
                    ),
                    trouble: troubles[key],
                  })
                })}
                {soonSteps.map(({ plant, problem }) => (
                  <li key={problem.id} className="relative flex min-h-14 items-center gap-3 py-1.5">
                    <div className="min-w-0 flex-1 wrap-anywhere">
                      <button
                        type="button"
                        aria-label={`${names.plants.get(plant.id)}, ${problemName(problem)}`}
                        className={`font-semibold ${wholeRow}`}
                        onClick={(event) =>
                          open(event, { show: 'problem', plantId: plant.id, problemId: problem.id })
                        }
                      >
                        {plantName(plant)}
                      </button>
                      <p className="text-[0.9375rem] text-muted">
                        {problemStatus(problem)}
                      </p>
                    </div>
                    <Icon of="more" className="size-5 shrink-0 text-muted" />
                  </li>
                ))}
              </ul>
            </Fold>
          )}
          {done.length > 0 && (
            <Fold as="h2" title="Done today" value={done.length} open={false}>
              <ul className={list}>{done.map(({ item, words }) => small(item.id, item, words))}</ul>
            </Fold>
          )}
          {undated.length > 0 && (
            <Fold as="h2" title="No watering date" value={undated.length} open={false}>
              <ul className={list}>
                {undated.map(({ item, words }) => small(item.id, item, words))}
              </ul>
            </Fold>
          )}
          {waking.length > 0 && (
            <GoRow
              title="New growth yet?"
              value={waking.length === 1 ? '1 plant' : `${waking.length} plants`}
              onClick={(event) => open(event, { show: 'growth', ids: waking.map(({ id }) => id), at: 0 })}
            />
          )}
          {unseen.length > 0 && (
            <Fold as="h2" title="Time for a new photo" value={unseen.length} open={false}>
              <ul className={list}>
                {unseen.map((plant) => (
                  <li key={plant.id} className="relative flex min-h-14 items-center gap-3 py-1.5">
                    <div className="min-w-0 flex-1 wrap-anywhere">
                      <button
                        type="button"
                        aria-label={`Photos of ${names.plants.get(plant.id)}`}
                        className={`font-semibold ${wholeRow}`}
                        onClick={(event) => open(event, { show: 'photos', plant })}
                      >
                        {plantName(plant)}
                      </button>
                      {plant.photo && (
                        <p className="text-[0.9375rem] text-muted">Last one {agoWords(plant.photo.on)}</p>
                      )}
                    </div>
                    <Icon of="more" className="size-5 shrink-0 text-muted" />
                  </li>
                ))}
              </ul>
            </Fold>
          )}
        </div>
      )}
      {whose === 'MINE' && (
        <ChooseMine none={noneMine} onChoose={(event) => open(event, { show: 'my-plants' })} />
      )}
    </>
  )
}
