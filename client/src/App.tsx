import type { CareEntry } from '@potluck/shared'
import { useCallback, useEffect, useEffectEvent, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { api, ApiError, type Everything } from './api'
import { idOf, nameOf, target, type Subject } from './care'
import type { Saved } from './forms'
import { OpenPanel, type Panel } from './Panel'
import { Icon, Sprout } from './pictures'
import { Plants, rowOf, type Find } from './Plants'
import { Propagation } from './Propagation'
import { Settings } from './Settings'
import { scannedId } from './tags'
import { Today, useTicks } from './Today'
import { Button } from './ui'
import { today } from './words'

const retryDelayMs = 2000
const savedMessageMs = 6000

const tabs = [
  { name: 'Today', hash: '#today', icon: 'today' },
  { name: 'Plants', hash: '#plants', icon: 'plants' },
  { name: 'Propagation', hash: '#propagation', icon: 'propagation' },
] as const

/** The tab is in the address, so the back gesture and a saved link work. */
function useTab() {
  const read = () => tabs.find(({ hash }) => hash === window.location.hash) ?? tabs[0]
  const [tab, setTab] = useState(read)
  useEffect(() => {
    const changed = () => {
      setTab(read)
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  useEffect(() => {
    document.title = `${tab.name} · Potluck`
  }, [tab])
  return tab
}

export function App() {
  const [everything, setEverything] = useState<Everything>()
  const [failed, setFailed] = useState(false)
  const [panel, setPanel] = useState<Panel>()
  const [saved, setSaved] = useState<Saved>()
  const [trouble, setTrouble] = useState<{ id: string; message: string }>()
  const [find, setFind] = useState<Find>({ text: '' })
  const watering = useRef(new Set<string>())
  const opener = useRef<HTMLElement>(null)
  const tab = useTab()

  const waterings = useRef(0)
  const load = useCallback(async () => {
    let before: number
    let now: Everything
    // A list asked for before a watering was saved would hide it, so ask again.
    do {
      before = waterings.current
      now = await api.everything()
    } while (before !== waterings.current)
    setEverything(now)
    setFailed(false)
    return now
  }, [])

  const refresh = async () => {
    waterings.current++
    await load().catch(() => setFailed(true))
  }
  const ticks = useTicks(refresh, setSaved, onAlready)
  const settle = useEffectEvent(ticks.settle)
  /** Only once everything is here, so signing in again first still ends at the pot. */
  function openScanned() {
    const id = scannedId()
    if (!id) return
    // Reloading later shouldn't open it again.
    window.history.replaceState(null, '', '/#today')
    setPanel({ show: 'tag', id })
  }

  // The page can open before the server is ready, so keep trying. Coming back to it loads it
  // again, because someone else may have watered, or it may be a new day.
  useEffect(() => {
    let stopped = false
    let retry: ReturnType<typeof setTimeout> | undefined
    const attempt = (): Promise<unknown> =>
      load().then(() => {
        settle()
        openScanned()
      }, () => {
        if (stopped) return
        setFailed(true)
        clearTimeout(retry)
        retry = setTimeout(attempt, retryDelayMs)
      })
    const back = () => {
      if (document.visibilityState !== 'visible') return
      clearTimeout(retry)
      void attempt()
    }
    void attempt()
    document.addEventListener('visibilitychange', back)
    return () => {
      stopped = true
      clearTimeout(retry)
      document.removeEventListener('visibilitychange', back)
    }
  }, [load])

  useEffect(() => {
    if (!saved) return
    const timer = setTimeout(() => setSaved(undefined), savedMessageMs)
    return () => clearTimeout(timer)
  }, [saved])

  function open(event: MouseEvent<HTMLElement>, next: Panel) {
    // Safari doesn't focus a button when it's tapped, so the sheet can't remember it for us.
    opener.current = event.currentTarget
    setSaved(undefined)
    setTrouble(undefined)
    setPanel(next)
  }

  /** Starting out on Today leads to Plants, where the first pot and plant will show up. */
  function add(event: MouseEvent<HTMLElement>, next: Panel) {
    open(event, next)
    if (tab.name !== 'Plants') window.location.assign('#plants')
  }

  /** Someone else did it first. Shows theirs and asks, instead of logging it twice. */
  function onAlready(of: Subject, entry: CareEntry) {
    // One tap on a row opens no sheet, so there's no button to go back to yet.
    if (!panel) opener.current = document.getElementById(idOf(of))
    setSaved(undefined)
    setPanel({ show: 'already', of, entry })
    void load().catch(() => setFailed(true))
  }

  function close() {
    flushSync(() => setPanel(undefined))
    backTo(opener.current)?.focus({ preventScroll: true })
  }

  /** A finished job may have taken its button with it. */
  const backTo = (button: HTMLElement | null) =>
    button?.isConnected ? button : document.getElementById('title')

  async function done(result: Saved, next?: (now: Everything) => Panel | undefined) {
    waterings.current++
    // Already saved, so a failed reload must not look like a failed save.
    const now = await load().catch(() => setFailed(true))
    if (now) ticks.settle()
    // The next step needs the new list.
    const following = now && next?.(now)
    if (following) setPanel(following)
    else show(result, now ?? everything)
  }

  function show(result: Saved, now = everything) {
    // A cutting has a row of its own in Propagation, even in a shared jar.
    const rowId = tab.name === 'Propagation' ? result.id : now && rowOf(result.id, now)
    flushSync(() => {
      setPanel(undefined)
      setSaved(result)
    })
    // A search or a room could be hiding what was just saved.
    if (tab.name === 'Plants' && rowId && !document.getElementById(rowId)) flushSync(() => setFind({ text: '' }))
    // Show the new or changed item, or what's next to a removed one. If the list couldn't refresh, go back to the button.
    const row = document.getElementById(rowId ?? result.id ?? '')
    // A folded list can't take focus.
    const name = row?.closest('details:not([open])') ? null : row
    ;(name ?? backTo(opener.current))?.focus({ preventScroll: true })
    name?.closest('li')?.scrollIntoView({ block: 'nearest' })
  }

  /** One tap. The list is updated in place, so the button can't offer the same job again. */
  async function water(of: Subject, seen?: CareEntry) {
    const id = idOf(of)
    if (!everything || watering.current.has(id)) return
    watering.current.add(id)
    setTrouble(undefined)
    try {
      const [entry] = await api.logCare({ to: [target(of)], kinds: ['WATER'], on: today(), ...(seen && { seen: [seen.id] }) })
      waterings.current++
      const update = <T extends { id: string; lastWatering: CareEntry | null }>(item: T): T =>
        entry && item.id === id ? { ...item, lastWatering: entry } : item
      setEverything(
        (now) =>
          now && {
            ...now,
            containers: now.containers.map(update),
            plants: now.plants.map(update),
          },
      )
      setSaved({ id, message: `${nameOf(of, everything)} watered.` })
    } catch (err) {
      const already = err instanceof ApiError && err.already?.[0]
      if (already) return onAlready(of, already.entry)
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Try again.'
      setTrouble({ id, message: `Not saved. ${message}` })
    } finally {
      watering.current.delete(id)
    }
  }

  const empty = everything?.containers.length === 0 && everything.plants.length === 0

  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 pt-2 pb-28">
      <header className="flex flex-wrap items-center gap-x-3">
        <div className="flex min-h-11 w-full justify-end">
          <Settings everything={everything} reload={load} />
        </div>
        <h1 id="title" tabIndex={-1} className="flex-1 text-[2rem] leading-[1.1] outline-none">{tab.name}</h1>
        {empty && (
          <>
            <Button look="primary" onClick={(event) => add(event, { show: 'add-pot' })}>
              Add a pot
            </Button>
            <Button onClick={(event) => add(event, { show: 'add-plant' })}>Add a plant</Button>
          </>
        )}
        {everything && !empty && tab.name === 'Plants' && (
          <Button
            look="primary"
            className="flex items-center gap-1.5 pl-3"
            onClick={(event) => open(event, { show: 'add' })}
          >
            <Icon of="add" className="size-5" />
            Add
          </Button>
        )}
        {everything && !empty && tab.name === 'Propagation' && (
          <Button
            look="primary"
            className="flex items-center gap-1.5 pl-3"
            onClick={(event) => open(event, { show: 'add-cutting' })}
          >
            <Icon of="add" className="size-5" />
            Add a cutting
          </Button>
        )}
      </header>

      {failed ? (
        <p role="alert">
          {everything
            ? "Can't refresh the list. Reload the page to see the latest."
            : "Can't load your plants. Trying again…"}
        </p>
      ) : (
        !everything && <p>Loading…</p>
      )}

      {everything && panel && (
        <OpenPanel
          panel={panel}
          everything={everything}
          go={setPanel}
          onDone={done}
          onShow={show}
          onWater={(of, seen) => void water(of, seen)}
          onAlready={onAlready}
          onReload={async () => {
            waterings.current++
            await load()
            ticks.settle()
          }}
          onTick={(task) => void ticks.toggle(task)}
          onClose={close}
        />
      )}

      {empty && (
        <div className="grid justify-items-center gap-2 px-4 py-12 text-center">
          <Sprout />
          <h2 className="mt-4 text-[1.375rem] leading-[1.15]">Nothing here yet</h2>
          <p className="text-muted">Add a pot first, then the plants that live in it.</p>
        </div>
      )}

      {everything && !empty && tab.name === 'Today' && (
        <Today everything={everything} ticks={ticks} open={open} refresh={refresh} say={setSaved} />
      )}

      {everything && !empty && tab.name === 'Plants' && (
        <Plants
          everything={everything}
          find={find}
          onFind={setFind}
          saved={saved}
          trouble={trouble}
          open={open}
          onWater={(of) => void water(of)}
        />
      )}

      {everything && !empty && tab.name === 'Propagation' && (
        <Propagation everything={everything} saved={saved} open={open} />
      )}

      {/* Always here, because screen readers only announce changes to something they know about. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-20 z-10 grid justify-items-center"
      >
        {saved && (
          <p className="max-w-md rounded-control bg-ink px-4 py-3 font-semibold wrap-anywhere text-page">
            {saved.message}
          </p>
        )}
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 border-t border-line bg-card">
        <ul className="mx-auto flex max-w-2xl">
          {tabs.map(({ name, hash, icon }) => {
            const current = name === tab.name
            return (
              <li key={name} className="flex-1">
                <a
                  href={hash}
                  aria-current={current ? 'page' : undefined}
                  className={`grid min-h-16 content-center justify-items-center gap-0.5 text-[0.8125rem] font-semibold -outline-offset-4 ${current ? 'text-accent' : 'text-muted hover:text-ink'}`}
                >
                  <span className={`rounded-full px-4 py-0.5 ${current ? 'bg-soft' : ''}`}>
                    <Icon of={icon} className="size-6" />
                  </span>
                  {name}
                </a>
              </li>
            )
          })}
        </ul>
      </nav>
    </main>
  )
}
