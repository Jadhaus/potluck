import { poleJobs, type CareKind } from '@potluck/shared'
import type { Database } from '../lib/database.js'
import { AlreadyDone, RequestError } from '../lib/errors.js'
import { saveCare } from '../plants/care.js'
import { fromDay, toDay } from '../plants/serialize.js'
import { needsCare, type Needy } from '../reminders/summary.js'
import type { TodoItem, TodoList } from './client.js'

const source = 'HOME_ASSISTANT' as const

interface Task {
  targetId: string
  job: string
  to: Needy['to']
  /** What ticking it off logs. */
  logs: CareKind
  title: string
  notes: string
}

const titles: Record<string, (name: string) => string> = {
  WATER: (name) => `Water ${name}`,
  CHANGE_WATER: (name) => `Change the water for ${name}`,
  FERTILIZE: (name) => `Fertilize ${name}`,
  WET_POLE: (name) => `Wet the moss pole for ${name}`,
  TIE_IN: (name) => `Tie in new growth on ${name}`,
  EXTEND_POLE: (name) => `Extend the moss pole for ${name}`,
}

/**
 * Everything the home needs today that one tick can answer. Pests and diseases stay in Potluck,
 * because what comes next depends on what someone sees.
 */
async function tasksFor(database: Database, day: string): Promise<Task[]> {
  const needy = await needsCare(database, null, day)
  return needy
    .toSorted((a, b) => (a.room ?? '').localeCompare(b.room ?? '') || a.name.localeCompare(b.name))
    .flatMap(({ to, name, room, jobs, dryness }) =>
      jobs.flatMap((found): Task[] => {
        // Still about watering, so it keeps its place on the list.
        const job = found === 'CHECK_SOIL' ? 'WATER' : found
        const title = titles[job]
        if (!title) return []
        const pole = poleJobs.find((one) => one === job)
        const notes = [
          room,
          found === 'CHECK_SOIL' && 'The soil was still damp last time',
          job === 'WATER' && dryness && `Water if ${dryness}`,
        ].filter(Boolean)
        return [
          {
            targetId: to.kind === 'CONTAINER' ? to.containerId : to.plantId,
            job,
            to,
            logs: pole ?? (job === 'FERTILIZE' ? 'FERTILIZE' : 'WATER'),
            title: title(name),
            notes: notes.map((note) => `${String(note)}.`).join(' '),
          },
        ]
      }),
    )
}

const keyOf = ({ targetId, job }: { targetId: string; job: string }) => `${targetId} ${job}`

/** Logs what was ticked off, together with the note that it was, so it can't count twice. */
async function tick(database: Database, id: string, task: Task | undefined, day: string) {
  const tickedOn = fromDay(day)
  try {
    await database.$transaction(async (tx) => {
      // No longer due means someone already did it in Potluck.
      const [entry] = task ? await saveCare(tx, { to: [task.to], kinds: [task.logs], on: day }, { source }) : []
      await tx.listItem.update({ where: { id }, data: { tickedOn, careId: entry?.id ?? null } })
    })
  } catch (err) {
    if (!(err instanceof AlreadyDone || err instanceof RequestError)) throw err
    await database.listItem.update({ where: { id }, data: { tickedOn, careId: null } })
  }
}

/**
 * Brings the list and Potluck together, both ways. First it takes in what was ticked and unticked,
 * then it makes the list match what's due. It never touches an item it didn't add.
 */
export async function syncList(database: Database, list: TodoList, day: string) {
  const items = new Map((await list.read()).map((item) => [item.id, item]))
  const byKey = async () => new Map((await tasksFor(database, day)).map((task) => [keyOf(task), task]))
  const before = await byKey()

  for (const row of await database.listItem.findMany()) {
    const item = items.get(row.id)
    if (!item) {
      // Someone deleted it, which isn't the same as doing it. It comes back if it's still due.
      await database.listItem.delete({ where: { id: row.id } })
    } else if (item.done && !row.tickedOn) {
      await tick(database, row.id, before.get(keyOf(row)), day)
    } else if (!item.done && row.tickedOn) {
      await database.$transaction([
        database.careEntry.deleteMany({ where: { id: row.careId ?? '', source } }),
        database.listItem.update({ where: { id: row.id }, data: { tickedOn: null, careId: null } }),
      ])
    }
  }

  const due = await byKey()
  const rows = await database.listItem.findMany()
  const over: string[] = []
  for (const row of rows) {
    const task = due.get(keyOf(row))
    const item = items.get(row.id)
    if (!item) continue
    if (!task) {
      // What was ticked stays until the next day, so a slip can be unticked.
      if (!row.tickedOn || toDay(row.tickedOn) < day) over.push(row.id)
      continue
    }
    due.delete(keyOf(row))
    const { title, notes } = task
    const changed = item.title !== title || item.notes !== notes
    // Due again although it's ticked: its care was taken back in Potluck, or a new day came round.
    if (changed || row.tickedOn) await list.change(row.id, { title, notes, ...(row.tickedOn && { done: false }) })
    if (row.tickedOn) {
      await database.listItem.update({ where: { id: row.id }, data: { tickedOn: null, careId: null } })
    }
  }
  if (over.length > 0) {
    await list.remove(over)
    await database.listItem.deleteMany({ where: { id: { in: over } } })
  }
  if (due.size === 0) return

  // Home Assistant doesn't say what it calls a new item, so they're found again by their words. One
  // that's already there is from before a crash or a restored backup.
  const known = new Set(rows.map(({ id }) => id))
  const claim = async (found: Iterable<TodoItem>) => {
    for (const { id, title, notes, done } of found) {
      if (done || known.has(id)) continue
      const task = [...due.values()].find((one) => one.title === title && one.notes === notes)
      if (!task) continue
      const { targetId, job } = task
      await database.listItem.create({ data: { id, targetId, job } })
      known.add(id)
      due.delete(keyOf(task))
    }
  }
  await claim(items.values())
  if (due.size === 0) return
  for (const { title, notes } of due.values()) await list.add({ title, notes })
  await claim(await list.read())
}
