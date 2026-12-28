import { sitSchema, type Sit } from '@potluck/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { Icon, Plate, Sprout } from './pictures'
import { Button, card } from './ui'
import { describeContainer, listPlants, nearDay, plantName } from './words'

type SitTask = Sit['tasks'][number]

/** The link is over or turned off, so trying again won't help. */
class LinkOver extends Error {}

/** The secret stays after the # of the address, and is only ever sent as a header. */
async function ask(key: string, path = '', init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`/api/sit${path}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${key}` },
    referrerPolicy: 'no-referrer',
  })
  if (response.status === 404 && path === '') throw new LinkOver()
  if (!response.ok) {
    const { error } = z.object({ error: z.string() }).catch({ error: '' }).parse(await response.json().catch(() => null))
    throw new Error(error)
  }
  return response
}
const readSit = async (response: Promise<Response>) => sitSchema.parse(await (await response).json())

/** Fetched with the secret, because an <img> can't send one. */
function usePhoto(key: string, id: string | null) {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    if (!id) return
    let url: string | undefined
    let gone = false
    ask(key, `/photos/${id}`)
      .then((response) => response.blob())
      .then((blob) => {
        if (gone) return
        url = URL.createObjectURL(blob)
        setSrc(url)
      })
      // The drawing stays.
      .catch(() => {})
    return () => {
      gone = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [key, id])
  return id ? src : undefined
}

/** A pot goes by its own name, or by what's in it. What it looks like helps to find it. */
function nameOf({ pot, plants }: SitTask): { name: string; looks: string } {
  const summaries = plants.map((plant, i) => ({ ...plant, id: String(i) }))
  const inside = listPlants(summaries)
  const [only] = summaries
  const kinds = summaries.length === 1 && only?.nickname && only.species
  return {
    name: pot?.name ?? inside,
    looks: [
      pot?.name && inside,
      kinds && kinds !== plantName(only) && kinds,
      pot ? describeContainer({ ...pot, id: '', location: null }) : 'No pot',
    ]
      .filter(Boolean)
      .join('\u00a0· '),
  }
}

function TaskRow(props: { task: SitTask; sitKey: string; busy: boolean; onToggle: () => void }) {
  const { task, sitKey, busy, onToggle } = props
  const { name, looks } = nameOf(task)
  const src = usePhoto(sitKey, task.plants.find(({ photo }) => photo)?.photo ?? null)
  const isDone = task.done !== null
  const water = task.job === 'WATER'
  return (
    <li className="flex items-start gap-3 py-3">
      <Plate of={task.pot ? 'pot' : 'plant'} id={task.id} src={src} large />
      <div className="min-w-0 flex-1 wrap-anywhere">
        <h4 className="font-display text-lg leading-[1.2] font-bold">{name}</h4>
        <p className="text-[0.9375rem] text-muted">{looks}</p>
        {isDone ? (
          <p className="mt-1 text-muted">Done. Tap again to undo.</p>
        ) : (
          <p className="mt-1">
            <span className="font-semibold">{water ? 'Water' : 'Change the water'}</span>
            {task.when && ` if ${task.when}`}
            {task.amountMl && <span className="block text-muted">About {task.amountMl} ml last time</span>}
          </p>
        )}
      </div>
      <button
        type="button"
        aria-pressed={isDone}
        aria-label={`${water ? 'Watered' : 'Changed the water of'} ${name}`}
        aria-disabled={busy}
        className="group grid size-11 shrink-0 place-items-center rounded-full"
        onClick={() => !busy && onToggle()}
      >
        <span
          className={`grid size-[34px] place-items-center rounded-full border-2 ${
            isDone ? 'border-accent bg-action text-action-ink' : 'border-muted text-transparent group-hover:bg-soft'
          }`}
        >
          <Icon of="tick" className="size-5" />
        </span>
      </button>
    </li>
  )
}

/** Under the room they're in, so nobody walks back and forth. In the same order, so ticking one never moves another. */
function groupByRoom(tasks: SitTask[]) {
  const rooms = new Map<string, SitTask[]>()
  const inOrder = tasks.toSorted((a, b) => nameOf(a).name.localeCompare(nameOf(b).name) || a.id.localeCompare(b.id))
  for (const task of inOrder) {
    const room = task.room ?? 'Somewhere at home'
    rooms.set(room, [...(rooms.get(room) ?? []), task])
  }
  return [...rooms].toSorted(([a], [b]) => a.localeCompare(b))
}

const Message = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <main className="mx-auto grid min-h-dvh max-w-md place-content-center justify-items-center gap-4 px-4 text-center">
    <Sprout />
    <h1 className="text-[1.375rem]">{title}</h1>
    {children}
  </main>
)

/** The whole of Potluck for a plant sitter: one trip's watering, with no account. */
export function SitPage({ sitKey }: { sitKey: string }) {
  const [sit, setSit] = useState<Sit>()
  const [failed, setFailed] = useState<'over' | 'offline'>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const saving = useRef(false)

  const load = useCallback(
    () =>
      readSit(ask(sitKey)).then(
        (fresh) => {
          // A tick on its way has newer news.
          if (!saving.current) setSit(fresh)
          setFailed(undefined)
        },
        (err: unknown) => setFailed(err instanceof LinkOver ? 'over' : 'offline'),
      ),
    [sitKey],
  )

  useEffect(() => {
    void load()
    // A phone keeps the page for days, and what's needed changes.
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  async function toggle({ id, done }: SitTask) {
    saving.current = true
    setBusy(true)
    setProblem('')
    try {
      setSit(
        await readSit(
          done
            ? ask(sitKey, `/done/${done}`, { method: 'DELETE' })
            : ask(sitKey, '/done', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id }),
              }),
        ),
      )
    } catch {
      setProblem("That didn't save. Check your connection, then tap it again.")
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  if (failed === 'over') {
    return (
      <Message title="This link is no longer in use">
        <p className="text-muted">The trip is over, or the link was turned off. Ask whoever sent it for a new one.</p>
      </Message>
    )
  }
  if (!sit) {
    return failed ? (
      <Message title="Can't load the plants">
        <p className="text-muted">Check your connection and try again.</p>
        <Button onClick={() => void load()}>Try again</Button>
      </Message>
    ) : (
      <main className="p-4" aria-busy="true">
        <p role="status">Loading the plants…</p>
      </main>
    )
  }

  const { startsOn, endsOn, today, notes, tasks } = sit
  const started = today > startsOn
  const now = started ? tasks.filter(({ days, done }) => done || days[0] === today) : []
  const left = now.filter(({ done }) => !done).length
  const later = new Map<string, SitTask[]>()
  for (const task of tasks) {
    for (const day of task.days) if (day > today) later.set(day, [...(later.get(day) ?? []), task])
  }
  const coming = [...later].toSorted(([a], [b]) => a.localeCompare(b))

  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 pt-6 pb-10">
      <header>
        <h1 className="text-[2rem] leading-[1.1]">Plant sitting</h1>
        <p className="mt-1 text-muted">
          {nearDay(startsOn)} to {nearDay(endsOn)}
        </p>
      </header>
      {failed && (
        <p role="alert" className="font-semibold text-warning">
          Can't reach Potluck, so this list may be old.
        </p>
      )}
      {notes && (
        <section className={card}>
          <h2 className="text-[1.375rem] leading-[1.15]">Good to know</h2>
          <p className="mt-1 wrap-anywhere whitespace-pre-line">{notes}</p>
        </section>
      )}
      <section>
        <h2 className="text-[1.375rem] leading-[1.15]">Today</h2>
        <p role="status" className="mt-1 text-muted">
          {!started
            ? `Nothing to do yet. This list starts the day after ${nearDay(startsOn)}.`
            : left > 0
              ? `${left} to water. If the soil is still damp, leave it and check again next time.`
              : now.length > 0
                ? 'All done for today. Thank you!'
                : 'Nothing needs water today.'}
        </p>
        {problem && (
          <p role="alert" className="mt-1 font-semibold text-warning">
            {problem}
          </p>
        )}
        <div className="mt-3 grid gap-4">
          {groupByRoom(now).map(([room, here]) => (
            <section key={room}>
              <h3 className="mb-1.5 font-sans text-base font-semibold wrap-anywhere">{room}</h3>
              <ul className={`${card} divide-y divide-line py-0`}>
                {here.map((task) => (
                  <TaskRow key={task.id} task={task} sitKey={sitKey} busy={busy} onToggle={() => void toggle(task)} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </section>
      {coming.length > 0 && (
        <section>
          <h2 className="text-[1.375rem] leading-[1.15]">Coming up</h2>
          <p className="mt-1 text-muted">Around these days. It changes as you tick things off.</p>
          <dl className={`${card} mt-3 divide-y divide-line py-0`}>
            {coming.map(([day, there]) => (
              <div key={day} className="flex gap-3 py-3">
                <dt className="w-16 shrink-0 font-semibold">{nearDay(day)}</dt>
                <dd className="min-w-0 flex-1 wrap-anywhere">
                  <ul className="grid gap-1">
                    {there.map((task) => (
                      <li key={task.id}>
                        {nameOf(task).name}
                        {task.room && <span className="text-muted"> ({task.room})</span>}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </main>
  )
}
