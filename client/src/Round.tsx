import { askOn, earlyDays, fineEarly, type CareKind, type JobKind } from '@potluck/shared'
import { useRef, useState } from 'react'
import { api, ApiError, type Everything } from './api'
import { target } from './care'
import { isCuttingCare } from './guide'
import type { Saved } from './forms'
import { listItems, type Item } from './LogRoom'
import { belongs, useSharing, type Whose } from './owners'
import { latestPhoto } from './photos'
import { Icon, Plate } from './pictures'
import { taskWords } from './schedule'
import { Sheet } from './Sheet'
import { checkLook, doneTo, isCheck, jobOrder, listTasks, looks, togetherIn, type Task } from './Today'
import { Button, Chip, Chips, SheetActions } from './ui'
import { careStatus, today } from './words'

const dayMs = 24 * 60 * 60 * 1000
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / dayMs)

/** Close to its day, and nothing in the pot minds water a little early. */
function canGoEarly({ item, job, due }: Task, everything: Everything): boolean {
  const left = days(today(), due.on)
  if (left <= 0 || due.postponed || left > earlyDays(days(due.last, due.on))) return false
  if (job === 'CHANGE_WATER') return true
  if (job !== 'WATER') return false
  // Without a hole, what the last watering left behind is still down there.
  if ('pot' in item.of && item.of.pot.hasDrainage === false) return false
  return togetherIn(item, everything).every(
    (plant) => isCuttingCare(plant) || fineEarly(plant.guide, due.winterNow),
  )
}

export interface RoundRoom {
  id: string
  name: string
  due: Task[]
  early: Task[]
}

const routeKey = 'potluck-route'
/** The rooms in the order they were last walked on this device. */
function savedRoute(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(routeKey) ?? '[]')
    return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : []
  } catch {
    return [] // Some browsers block storage.
  }
}
function saveRoute(walked: string[]) {
  try {
    const rest = savedRoute().filter((id) => !walked.includes(id))
    localStorage.setItem(routeKey, JSON.stringify([...walked, ...rest]))
  } catch {
    // It still works, but isn't remembered.
  }
}

/** Every room where something is due. Nearly due plants join in, but never add a room. */
export function roundRooms(everything: Everything, isTheirs: (item: Item) => boolean): RoundRoom[] {
  const tasks = listTasks(listItems(everything).filter(isTheirs))
  const route = savedRoute()
  const place = (id: string) => (route.includes(id) ? route.indexOf(id) : route.length)
  return [...everything.locations, { id: '', name: 'No room set' }]
    .map(({ id, name }) => {
      const here = tasks
        .filter(({ item }) => (item.room?.id ?? '') === id)
        .sort((a, b) => jobOrder.indexOf(a.job) - jobOrder.indexOf(b.job))
      return {
        id,
        name,
        due: here.filter(({ due }) => askOn(due) <= today()),
        early: here.filter((task) => canGoEarly(task, everything)),
      }
    })
    .filter(({ due }) => due.length > 0)
    .sort((a, b) => place(a.id) - place(b.id))
}

/** Where a round has got to. */
export interface RoundSoFar {
  whose: Whose
  /** The one being done. The first one, unless someone chose. */
  roomId?: string
  /** Finished or skipped, in the order they were walked. */
  walked: string[]
  skipped: string[]
  logged: number
}

const isWatering = (job: JobKind) => job === 'WATER' || job === 'CHANGE_WATER'

/**
 * One room after another. What's due for water starts ticked, like a room's own form. Everything
 * else waits for a tap, because nobody carries fertilizer on every round.
 */
export function Round(props: {
  everything: Everything
  round: RoundSoFar
  go: (round: RoundSoFar) => void
  /** Reloads, then carries on with `next`, or closes and says it when there's no more. */
  onDone: (saved: Saved, next?: RoundSoFar) => Promise<void>
  onShow: (saved: Saved) => void
  onClose: () => void
}) {
  const { everything, round, go, onDone, onShow, onClose } = props
  const { whose, walked, skipped, logged } = round
  const sharing = useSharing()
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)
  /** Kinds of care already saved here, if a later one failed. */
  const saved = useRef(new Set<string>())
  /** Care someone else logged first, that this person has now been told about. */
  const seen = useRef<string[]>([])

  const rooms = roundRooms(
    everything,
    (item) => !sharing || belongs(togetherIn(item, everything), whose, sharing.me),
  ).filter(({ id }) => !walked.includes(id) && !skipped.includes(id))
  const room = rooms.find(({ id }) => id === round.roomId) ?? rooms[0]
  const roomsDone = walked.length

  const summary = (count: number, inRooms: number): Saved => ({
    id: 'title',
    message:
      count === 0
        ? 'Round finished. Nothing was logged.'
        : `Round finished: ${count} ${count === 1 ? 'job' : 'jobs'} logged in ${inRooms === 1 ? '1 room' : `${inRooms} rooms`}.`,
  })

  if (!room) {
    return (
      <Sheet title="Nothing left on this round" onLeave={onClose}>
        <p>Someone may have done the rest already.</p>
        <SheetActions>
          <Button look="primary" onClick={() => onShow(summary(logged, roomsDone))}>
            Finish
          </Button>
        </SheetActions>
      </Sheet>
    )
  }

  const isTicked = (task: Task) =>
    picked[task.key] ?? (isWatering(task.job) && !isCheck(task) && room.due.includes(task))
  const ticked = [...room.due, ...room.early].filter(isTicked)
  const after = rooms[(rooms.indexOf(room) + 1) % rooms.length]
  const next = after === room ? undefined : after

  async function save(here: RoundRoom) {
    setBusy(true)
    setProblem(undefined)
    const kinds = new Map<CareKind, Task[]>()
    for (const task of ticked) {
      // Fresh water is logged as watering.
      const kind = task.job === 'CHANGE_WATER' ? 'WATER' : task.job
      kinds.set(kind, [...(kinds.get(kind) ?? []), task])
    }
    try {
      for (const [kind, tasks] of kinds) {
        const left = tasks.filter(({ key }) => !saved.current.has(key))
        if (left.length === 0) continue
        await api.logCare({
          to: left.map(({ item }) => target(item.of)),
          kinds: [kind],
          on: today(),
          seen: seen.current,
        })
        for (const { key } of left) saved.current.add(key)
      }
    } catch (err) {
      const already = err instanceof ApiError ? err.already : undefined
      if (already) {
        const theirs = ticked.filter(({ item }) => already.some(({ to }) => to === item.id))
        const same = theirs.filter(({ job }) =>
          already.some(({ entry }) => (entry.kind === 'FERTILIZE') === (job === 'FERTILIZE')),
        )
        seen.current.push(...already.map(({ entry }) => entry.id))
        setPicked((now) => ({ ...now, ...Object.fromEntries(same.map(({ key }) => [key, false])) }))
        const names = new Intl.ListFormat('en').format(new Set(same.map(({ item }) => item.short.name)))
        setProblem(`Someone already did this today for ${names}. It's unticked now. Check, then save again.`)
      } else {
        setProblem(`Not saved. ${err instanceof ApiError ? err.message : 'Something went wrong. Try again.'}`)
      }
      setBusy(false)
      return
    }
    const count = logged + ticked.length
    const nowWalked = [...walked, here.id]
    saveRoute(nowWalked)
    await onDone(
      next ? { id: undefined, message: `${here.name} done.` } : summary(count, nowWalked.length),
      next && { whose, walked: nowWalked, skipped, logged: count, roomId: next.id },
    )
    setBusy(false)
  }

  function skip(here: RoundRoom) {
    if (!next) return onShow(summary(logged, roomsDone))
    go({ ...round, skipped: [...skipped, here.id], roomId: next.id })
  }

  const line = (task: Task, early: boolean) => {
    const { key, item, job, due } = task
    const { verb, more } = taskWords(due, job, togetherIn(item, everything))
    const { icon, look } = isCheck(task) ? checkLook : looks[job]
    const on = isTicked(task)
    return (
      <label key={key} className="group flex min-h-11 cursor-pointer items-center gap-1.5 text-[0.9375rem] leading-[1.3]">
        <span className={`grid size-6 shrink-0 place-items-center rounded-full ${look}`}>
          <Icon of={icon} className="size-[15px]" />
        </span>
        <span className="min-w-0 flex-1 text-balance">
          {early ? (
            careStatus(due, job)
          ) : isCheck(task) ? (
            <>
              <span className="font-semibold">{verb}</span>
              <span className="text-muted">, tick if you watered</span>
            </>
          ) : (
            <>
              <span className="font-semibold">{verb}</span>
              <span className="text-muted">{more}</span>
            </>
          )}
        </span>
        <input
          type="checkbox"
          className="peer sr-only"
          aria-label={doneTo(item.name, isCheck(task) ? 'WATER' : job)}
          checked={on}
          disabled={busy}
          onChange={(e) => {
            setProblem(undefined)
            setPicked((now) => ({ ...now, [key]: e.target.checked }))
          }}
        />
        <span className="grid size-11 shrink-0 place-items-center rounded-full outline-accent peer-focus-visible:outline-2">
          <span
            className={`grid size-[34px] place-items-center rounded-full border-2 ${
              on ? 'border-accent bg-action text-action-ink' : 'border-muted text-transparent group-hover:bg-soft'
            }`}
          >
            <Icon of="tick" className="size-5" />
          </span>
        </span>
      </label>
    )
  }

  const rows = (tasks: Task[], early: boolean) => (
    <ul className="divide-y divide-line">
      {[...new Set(tasks.map(({ item }) => item))].map((item) => (
        <li key={item.id} className="flex gap-3 py-2.5">
          <Plate
            of={'pot' in item.of ? 'pot' : 'plant'}
            id={item.id}
            photo={latestPhoto(togetherIn(item, everything))}
          />
          <div className="min-w-0 flex-1 wrap-anywhere">
            <h3 className="text-lg leading-[1.2]">{item.short.name}</h3>
            {(item.short.extra || item.inside) && (
              <p className="text-[0.9375rem] text-muted">
                {[item.inside, item.short.extra].filter(Boolean).join('\u00a0· ')}
              </p>
            )}
            {tasks.filter((task) => task.item === item).map((task) => line(task, early))}
          </div>
        </li>
      ))}
    </ul>
  )

  const total = rooms.length + walked.length + skipped.length
  return (
    <Sheet key={room.id} title={room.name} onLeave={() => !busy && onClose()}>
      <p className="-mt-3 text-muted">
        Room {total - rooms.length + 1} of {total}. Untick anything you skip.
      </p>
      {rooms.length > 1 && (
        <Chips label="Rooms left">
          {rooms.map(({ id, name }) => (
            <Chip key={id} pressed={id === room.id} onClick={() => !busy && go({ ...round, roomId: id })}>
              {name}
            </Chip>
          ))}
        </Chips>
      )}
      {rows(room.due, false)}
      {room.early.length > 0 && (
        <section aria-labelledby="early" className="border-t border-line pt-4">
          <h3 id="early" className="text-lg leading-[1.15]">
            Nearly due
          </h3>
          <p className="mt-1 text-[0.9375rem] text-muted">
            These can have water a little early and save you a trip. Tick any you do.
          </p>
          {rows(room.early, true)}
        </section>
      )}
      <SheetActions>
        {problem && (
          <p role="alert" className="w-full font-semibold text-warning">
            {problem}
          </p>
        )}
        <Button look="primary" disabled={busy || ticked.length === 0} onClick={() => void save(room)}>
          {ticked.length > 0 ? `Save ${ticked.length}` : 'Save'}
          {next ? `, then ${next.name}` : ' and finish'}
        </Button>
        <Button disabled={busy} onClick={() => skip(room)}>
          {next ? 'Skip room' : 'Skip and finish'}
        </Button>
        {next && (
          <Button look="quiet" className="ml-auto" disabled={busy} onClick={onClose}>
            Stop
          </Button>
        )}
      </SheetActions>
    </Sheet>
  )
}
