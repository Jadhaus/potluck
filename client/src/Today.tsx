import type { Due, ScheduleKind } from '@potluck/shared'
import { useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { api, ApiError, type Everything } from './api'
import { target } from './care'
import type { Saved } from './forms'
import { listItems, type Item } from './LogRoom'
import type { Panel } from './Panel'
import { Icon, Plate } from './pictures'
import { dayHint } from './schedule'
import { Button, card } from './ui'
import { askOn, careStatus, plantsIn, potFacts, today } from './words'

type Dated = Extract<Due, { on: string }>

/** One job on one pot, or on a plant with no pot. */
export interface Task {
  key: string
  item: Item
  job: ScheduleKind
  due: Dated
}

const dayMs = 24 * 60 * 60 * 1000
const soonDays = 7

const nextOf = ({ of }: Item) => ('pot' in of ? of.pot.next : of.plant.next)

/** Every job with a date. */
function listTasks(items: Item[]): Task[] {
  return items.flatMap((item) => {
    const next = nextOf(item)
    if (!next) return []
    const { water, fertilizer } = next
    const jobs: [ScheduleKind, Due | null][] = [
      [fertilizer ? 'WATER' : 'CHANGE_WATER', water],
      ['FERTILIZE', fertilizer],
    ]
    return jobs.flatMap(([job, due]) => {
      if (!due || due.on === null) return []
      // Watered from Plants a moment ago, so this date is out of date.
      const { lastWatering } = item
      const wateredToday = lastWatering?.on === today() && due.last < today()
      if (job !== 'FERTILIZE' && wateredToday) return []
      return [{ key: `${item.id} ${job}`, item, job, due }]
    })
  })
}

type Tick = { task: Task; entryId?: string }

/**
 * Jobs ticked on Today. They stay in the list, ticked, so nothing moves under someone's thumb
 * and a second tap undoes the first. `refresh` never fails.
 */
export function useTicks(refresh: () => Promise<void>, say: (saved: Saved) => void) {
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
        const kind = job === 'FERTILIZE' ? 'FERTILIZE' : 'WATER'
        const [entry] = await api.logCare({ to: [target(item.of)], kinds: [kind], on: today() })
        setTicks((now) => ({ ...now, [key]: { task, entryId: entry?.id } }))
      } catch (err) {
        drop(key)
        throw err
      }
      say({ id: undefined, message: `${item.name} ${doneWords[job]}.` })
      void refresh()
    })
  }

  const bringBack = (task: Task) =>
    run(task.key, async () => {
      if (task.due.postponed) await api.bringBack(task.due.postponed.id)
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

const doneWords = {
  WATER: 'watered',
  FERTILIZE: 'fertilized',
  CHANGE_WATER: 'given fresh water',
} satisfies Record<ScheduleKind, string>

const tags = {
  WATER: { word: 'Water', icon: 'water', look: 'bg-tag-water text-tag-water-ink' },
  CHANGE_WATER: { word: 'Water', icon: 'water', look: 'bg-tag-water text-tag-water-ink' },
  FERTILIZE: {
    word: 'Fertilize',
    icon: 'fertilize',
    look: 'bg-tag-fertilize text-tag-fertilize-ink',
  },
} as const

/** Pointed like a plant label. Only for tasks. */
function Tag({ job }: { job: ScheduleKind }) {
  const { word, icon, look } = tags[job]
  return (
    <span
      className={`inline-flex h-6 items-center gap-1 rounded-l-md pr-4 pl-2 text-[0.9375rem] font-semibold [clip-path:polygon(0_0,calc(100%-10px)_0,100%_50%,calc(100%-10px)_100%,0_100%)] ${look}`}
    >
      <Icon of={icon} className="size-[15px]" />
      {word}
    </span>
  )
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function Folded({ title, open, children }: { title: string; open: boolean; children: ReactNode }) {
  return (
    <details open={open} className={`group ${card} py-1.5`}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control font-semibold [&::-webkit-details-marker]:hidden">
        <Icon of="more" className="size-5 text-muted group-open:rotate-90" />
        <h2 className="text-lg leading-[1.15]">{title}</h2>
      </summary>
      <div className="pb-2">{children}</div>
    </details>
  )
}

export function Today(props: {
  everything: Everything
  ticks: ReturnType<typeof useTicks>
  open: (event: MouseEvent<HTMLElement>, panel: Panel) => void
}) {
  const { everything, open } = props
  const { ticks, troubles, toggle, bringBack } = props.ticks
  const items = listItems(everything)
  const tasks = listTasks(items)
  const day = today()
  const soon = new Date(Date.parse(day) + soonDays * dayMs).toISOString().slice(0, 10)

  // What was ticked stays where it was, even once the new list no longer has it.
  const ticked = Object.values(ticks).map(({ task }) => task)
  const now = [
    ...tasks.filter(({ key, due }) => !ticks[key] && askOn(due) <= day),
    ...ticked,
  ]
  const left = now.filter(({ key }) => !ticks[key]).length
  const next = tasks
    .filter(({ key, due }) => !ticks[key] && askOn(due) > day)
    .filter(({ due }) => askOn(due) <= soon || due.postponed?.on === day)
    .sort((a, b) => askOn(a.due).localeCompare(askOn(b.due)))

  const done = items.flatMap((item) => {
    const fertilizer = nextOf(item)?.fertilizer
    const jobs = [
      item.lastWatering?.on === day && !ticks[`${item.id} WATER`] && !ticks[`${item.id} CHANGE_WATER`] && 'Watered',
      fertilizer?.on &&
        fertilizer.last === day &&
        // Skipping counts from today too, but nothing was done.
        !(fertilizer.postponed && !fertilizer.postponed.until) &&
        !ticks[`${item.id} FERTILIZE`] &&
        'Fertilized',
    ].filter((job) => typeof job === 'string')
    return jobs.length > 0 ? [{ item, words: jobs.join(' and ').replace('and F', 'and f') }] : []
  })

  const undated = items.flatMap((item) => {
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
        rows: rows.map((jobs) => jobs.sort((a, b) => b.job.localeCompare(a.job))),
      }
    })
    .filter(({ rows }) => rows.length > 0)

  const details = ({ of }: Item): Panel =>
    'pot' in of ? { show: 'pot', pot: of.pot } : { show: 'plant', plant: of.plant }

  const taskLine = (task: Task) => {
    const { key, item, job, due } = task
    const isDone = key in ticks
    const together = 'pot' in item.of ? plantsIn(item.id, everything.plants) : [item.of.plant]
    const hint = dayHint(due, job, together)
    const what = tags[job].word.toLowerCase()
    return (
      <div key={key}>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            {hint && !isDone && <p className="pt-2">{hint}</p>}
            <div className="flex min-h-11 flex-wrap items-center gap-x-3">
              <Tag job={job} />
              {isDone ? (
                <span className="text-[0.9375rem] text-muted">Done. Tap again to undo.</span>
              ) : (
                <>
                  <Button
                    look="quiet"
                    aria-label={`Why today? ${item.name}, ${what}`}
                    onClick={(event) => open(event, details(item))}
                  >
                    Why today?
                  </Button>
                  <Button
                    look="quiet"
                    aria-label={`Not now: ${item.name}, ${what}`}
                    onClick={(event) => open(event, { show: 'later', of: item.of, job })}
                  >
                    Not now
                  </Button>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            aria-pressed={isDone}
            aria-label={`${item.name} ${doneWords[job]}`}
            className="group grid size-11 shrink-0 place-items-center rounded-full"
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
        </div>
        {troubles[key] && (
          <p role="alert" className="pb-2 font-semibold text-warning">
            {troubles[key]}
          </p>
        )}
      </div>
    )
  }

  const row = (jobs: Task[]) => {
    const { id, of, name, inside } = jobs[0]!.item
    const facts =
      'pot' in of
        ? [...potFacts({ ...of.pot, location: null }, everything.plants), inside].filter(Boolean)
        : [of.plant.nickname && of.plant.species, of.plant.placement?.kind === 'WATER' && 'In water'].filter(Boolean)
    return (
      <li key={id} className="pt-3 pb-1">
        <div className="flex items-center gap-3">
          <Plate of={'pot' in of ? 'pot' : 'plant'} id={id} />
          <div className="min-w-0 flex-1 wrap-anywhere">
            <h3 id={id} tabIndex={-1} className="text-xl leading-[1.15] outline-none">
              {name}
            </h3>
            {facts.length > 0 && (
              <p className="mt-0.5 text-[0.9375rem] text-muted">{facts.join('\u00a0· ')}</p>
            )}
          </div>
        </div>
        {jobs.map(taskLine)}
      </li>
    )
  }

  const small = (key: string, item: Item, words: string, action: ReactNode, trouble?: string) => (
    <li key={key} className="py-1.5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1 wrap-anywhere">
          <p className="font-semibold">{item.name}</p>
          <p className="text-[0.9375rem] text-muted">
            {[words, item.room?.name].filter(Boolean).join('\u00a0· ')}
          </p>
        </div>
        {action}
      </div>
      {trouble && (
        <p role="alert" className="font-semibold text-warning">
          {trouble}
        </p>
      )}
    </li>
  )
  const detailsButton = (item: Item, about: string) => (
    <Button
      look="quiet"
      aria-label={`Details of ${item.name}, ${about}`}
      onClick={(event) => open(event, details(item))}
    >
      Details
    </Button>
  )
  const list = 'divide-y divide-line'

  return (
    <>
      <p className="-mt-4 text-muted">
        {left > 0
          ? `${count(left, 'thing', 'things')} to do`
          : ticked.length > 0
            ? 'All done for now.'
            : next.length > 0
            ? "Nothing to do now. Here's what's next."
            : 'Nothing to do now.'}
      </p>

      {rooms.map((room) => (
        <section key={room.id} aria-labelledby={`room-${room.id}`} className="grid gap-3">
          <h2 id={`room-${room.id}`} className="text-[1.375rem] leading-[1.15] wrap-anywhere">
            {room.name}
          </h2>
          <ul className={`${card} ${list} py-0`}>{room.rows.map(row)}</ul>
        </section>
      ))}

      {next.length > 0 && (
        <Folded key={`next ${now.length === 0}`} title={`Coming up (${next.length})`} open={now.length === 0}>
          <ul className={list}>
            {next.map((task) => {
              const { key, item, job, due } = task
              const { postponed } = due
              const why = postponed && (postponed.until ? ', put off' : ', skipped this time')
              return small(
                key,
                item,
                careStatus(due, job) + (why ?? ''),
                postponed ? (
                  <Button
                    look="quiet"
                    aria-label={`Bring back ${item.name}, ${tags[job].word.toLowerCase()}`}
                    onClick={() => void bringBack(task)}
                  >
                    Bring back
                  </Button>
                ) : (
                  detailsButton(item, `${tags[job].word.toLowerCase()} coming up`)
                ),
                troubles[key],
              )
            })}
          </ul>
        </Folded>
      )}

      {done.length > 0 && (
        <Folded title={`Done today (${done.length})`} open={false}>
          <ul className={list}>
            {done.map(({ item, words }) =>
              small(item.id, item, words, detailsButton(item, 'done today')),
            )}
          </ul>
        </Folded>
      )}

      {undated.length > 0 && (
        <Folded title={`No watering date (${undated.length})`} open={false}>
          <ul className={list}>
            {undated.map(({ item, words }) =>
              small(item.id, item, words, detailsButton(item, 'no watering date')),
            )}
          </ul>
        </Folded>
      )}
    </>
  )
}
