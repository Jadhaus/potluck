import type { CareEntry, Container, Plant } from '@potluck/shared'
import { useCallback, useEffect, useEffectEvent, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { api, ApiError, type Everything } from './api'
import { idOf, nameOf, target, type Subject } from './care'
import { hasCare } from './LogRoom'
import { clashes, needsSeason, rowStatus } from './schedule'
import type { Saved } from './forms'
import { OpenPanel, type Panel } from './Panel'
import { Icon, Plate, Sprout } from './pictures'
import { Today, useTicks } from './Today'
import { Button, card } from './ui'
import { agoWords, nameAll, placementWords, plantName, potDetails, today } from './words'

const retryDelayMs = 2000
const savedMessageMs = 6000

const tabs = [
  { name: 'Today', hash: '#today', icon: 'today' },
  { name: 'Plants', hash: '#plants', icon: 'plants' },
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

  const ticks = useTicks(async () => {
    waterings.current++
    await load().catch(() => setFailed(true))
  }, setSaved)
  const settle = useEffectEvent(ticks.settle)

  // The page can open before the server is ready, so keep trying. Coming back to it loads it
  // again, because someone else may have watered, or it may be a new day.
  useEffect(() => {
    let stopped = false
    let retry: ReturnType<typeof setTimeout> | undefined
    const attempt = (): Promise<unknown> =>
      load().then(settle, () => {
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
    else show(result)
  }

  function show(result: Saved) {
    flushSync(() => {
      setPanel(undefined)
      setSaved(result)
    })
    // Show the new or changed item, or what's next to a removed one. If the list couldn't refresh, go back to the button.
    const name = document.getElementById(result.id ?? 'title')
    ;(name ?? backTo(opener.current))?.focus({ preventScroll: true })
    name?.closest('li')?.scrollIntoView({ block: 'nearest' })
  }

  /** One tap. The list is updated in place, so the button can't offer the same job again. */
  async function water(of: Subject) {
    const id = idOf(of)
    if (!everything || watering.current.has(id)) return
    watering.current.add(id)
    setTrouble(undefined)
    try {
      const [entry] = await api.logCare({ to: [target(of)], kinds: ['WATER'], on: today() })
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
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Try again.'
      setTrouble({ id, message: `Not saved. ${message}` })
    } finally {
      watering.current.delete(id)
    }
  }

  /** The links under a pot, or under a plant that has none. */
  function links(of: Subject, label: string, vacant = false) {
    const id = idOf(of)
    const { lastWatering, next } = 'pot' in of ? of.pot : of.plant
    // A plant just out of a pot shows that pot's watering, which isn't its own to undo.
    const own = 'pot' in of || !lastWatering?.container
    const wateredToday = lastWatering && own && agoWords(lastWatering.on) === 'today'
    return (
      <>
        <div className="mt-1 flex items-center gap-3">
          {vacant ? (
            <Button
              look="quiet"
              aria-label={`Add a plant to ${label}`}
              onClick={(event) => open(event, { show: 'add-plant', potId: id })}
            >
              Add a plant
            </Button>
          ) : (
            <Button
              look="quiet"
              aria-label={wateredToday ? `Watered today: ${label}` : `Water ${label}`}
              onClick={(event) => {
                if (wateredToday) open(event, { show: 'watered', of, entry: lastWatering })
                else void water(of)
              }}
            >
              {wateredToday ? 'Watered today' : 'Water'}
            </Button>
          )}
          <span className="min-w-0 flex-1 text-[0.9375rem] text-muted">
            {vacant
              ? // An unnamed pot already says so in its name.
                'pot' in of && of.pot.name && 'Empty'
              : !wateredToday &&
                rowStatus(
                  next,
                  lastWatering ? agoWords(lastWatering.on) : undefined,
                  everything?.plants ?? [],
                )}
          </span>
          <Button
            look="quiet"
            aria-label={`Details of ${label}`}
            onClick={(event) =>
              open(event, 'pot' in of ? { show: 'pot', pot: of.pot } : { show: 'plant', plant: of.plant })
            }
          >
            Details
          </Button>
        </div>
        {trouble?.id === id && (
          <p role="alert" className="font-semibold text-warning">
            {trouble.message}
          </p>
        )}
      </>
    )
  }

  const itemClass = (id: string) =>
    `scroll-mt-4 scroll-mb-24 ${saved?.id === id && !saved.removed ? 'just-saved' : ''}`

  const names = everything && nameAll(everything)
  const plantLabel = (plant: Plant) => names?.plants.get(plant.id) ?? plantName(plant)
  const plantLabels = new Set(names?.plants.values())

  const plantRow = (plant: Plant) => (
    <li key={plant.id} className={`py-2.5 ${itemClass(plant.id)}`}>
      <div className="flex items-center gap-3">
        <Plate of="plant" id={plant.id} />
        <div className="min-w-0 flex-1 wrap-anywhere">
          <p
            id={plant.id}
            tabIndex={-1}
            className="font-display text-lg leading-[1.15] font-bold outline-none"
          >
            {plantName(plant)}
          </p>
          {plant.nickname && plant.species && (
            <p className="text-[0.9375rem] text-muted italic">{plant.species}</p>
          )}
        </div>
        {plant.placement?.container && (
          <Button
            look="quiet"
            aria-label={`Details of ${plantLabel(plant)}`}
            onClick={(event) => open(event, { show: 'plant', plant })}
          >
            Details
          </Button>
        )}
      </div>
      {!plant.placement?.container && links({ plant }, plantLabel(plant))}
    </li>
  )

  const potCard = (container: Container, plants: Plant[]) => {
    const name = names?.pots.get(container.id) ?? ''
    // A pot and a plant can share a name, and their buttons mustn't.
    const label = plantLabels.has(name) ? `${name} (pot)` : name
    return (
      <li key={container.id} className={`${card} ${itemClass(container.id)}`}>
        <div className="flex items-center gap-3">
          <Plate of="pot" id={container.id} />
          <div className="min-w-0 flex-1 wrap-anywhere">
            <h3 id={container.id} tabIndex={-1} className="text-xl leading-[1.15] outline-none">{name}</h3>
            <p className="mt-0.5 text-[0.9375rem] text-muted">
              {potDetails(container, plants)}
            </p>
          </div>
        </div>
        {links({ pot: container }, label, plants.length === 0)}
        {container.next?.water.on && clashes(plants, 'WATER') && (
          <p className="pb-2 text-[0.9375rem]">Its plants need different watering. See Details.</p>
        )}
        {plants.length > 0 && (
          <ul className="mt-1 -mb-2.5 divide-y divide-line border-t border-line">{plants.map(plantRow)}</ul>
        )}
      </li>
    )
  }

  const potless = everything?.plants.filter((plant) => !plant.placement?.container) ?? []
  const empty = everything?.containers.length === 0 && potless.length === 0

  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 pt-6 pb-28">
      <header className="flex flex-wrap items-center gap-3">
        <h1 id="title" tabIndex={-1} className="flex-1 text-[2rem] leading-[1.1] outline-none">{tab.name}</h1>
        {everything && (tab.name === 'Plants' || empty) && (
          <>
            <Button
              look={empty ? 'primary' : 'secondary'}
              onClick={(event) => add(event, { show: 'add-pot' })}
            >
              Add a pot
            </Button>
            <Button
              look={empty ? 'secondary' : 'primary'}
              onClick={(event) => add(event, { show: 'add-plant' })}
            >
              Add a plant
            </Button>
          </>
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
          onWater={(of) => void water(of)}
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
        <Today everything={everything} ticks={ticks} open={open} />
      )}

      {tab.name === 'Plants' && everything && hasCare(everything) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button id="log-room" onClick={(event) => open(event, { show: 'log-room' })}>
            Log care for a room
          </Button>
          {needsSeason(everything.plants) && (
            <Button look="quiet" onClick={(event) => open(event, { show: 'season' })}>
              Winter setting
            </Button>
          )}
        </div>
      )}

      {tab.name === 'Plants' && everything && everything.containers.length > 0 && (
        <section aria-labelledby="pots" className="grid gap-3">
          <h2 id="pots" className="text-[1.375rem] leading-[1.15]">
            Pots
          </h2>
          <ul className="grid gap-3">
            {everything.containers.map((container) =>
              potCard(
                container,
                everything.plants.filter((p) => p.placement?.container?.id === container.id),
              ),
            )}
          </ul>
        </section>
      )}

      {tab.name === 'Plants' && potless.length > 0 && (
        <section aria-labelledby="potless" className="grid gap-3">
          <h2 id="potless" className="text-[1.375rem] leading-[1.15]">
            Not in a pot
          </h2>
          <ul className="grid gap-3">
            {potless.map((plant) => (
              <li key={plant.id} className={card}>
                {plant.placement && <p className="text-[0.9375rem] text-muted">{placementWords(plant.placement)}</p>}
                <ul>{plantRow(plant)}</ul>
              </li>
            ))}
          </ul>
        </section>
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
