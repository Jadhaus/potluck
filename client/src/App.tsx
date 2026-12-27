import type { Container, Plant } from '@potluck/shared'
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { api, type Everything } from './api'
import { AddContainer, AddPlant, MovePlant, type Saved } from './forms'
import { History, type HistoryOf } from './History'
import { Plate, Sprout } from './pictures'
import { Button, card } from './ui'
import { nameAll, placementWords, plantName, potFacts } from './words'

const retryDelayMs = 2000
const savedMessageMs = 6000

type Panel =
  | { show: 'add-pot' }
  | { show: 'add-plant' }
  | { show: 'move'; plant: Plant }
  | { show: 'history'; of: HistoryOf }

export function App() {
  const [everything, setEverything] = useState<Everything>()
  const [failed, setFailed] = useState(false)
  const [panel, setPanel] = useState<Panel>()
  const [saved, setSaved] = useState<Saved>()
  const opener = useRef<HTMLElement>(null)

  const load = useCallback(async () => {
    setEverything(await api.everything())
    setFailed(false)
  }, [])

  // The page can open before the server is ready, so keep trying.
  useEffect(() => {
    let stopped = false
    let retry: ReturnType<typeof setTimeout> | undefined
    const attempt = () =>
      load().catch(() => {
        if (stopped) return
        setFailed(true)
        retry = setTimeout(attempt, retryDelayMs)
      })
    void attempt()
    return () => {
      stopped = true
      clearTimeout(retry)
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
    setPanel(next)
  }

  function close() {
    flushSync(() => setPanel(undefined))
    opener.current?.focus({ preventScroll: true })
  }

  async function done(result: Saved) {
    // Already saved, so a failed reload must not look like a failed save.
    await load().catch(() => setFailed(true))
    flushSync(() => {
      setPanel(undefined)
      setSaved(result)
    })
    // Show the new or moved item. If the list couldn't refresh, go back to the button.
    const name = document.getElementById(result.id)
    ;(name ?? opener.current)?.focus({ preventScroll: true })
    name?.closest('li')?.scrollIntoView({ block: 'nearest' })
  }

  const itemClass = (id: string) =>
    `scroll-mt-4 scroll-mb-24 ${saved?.id === id ? 'just-saved' : ''}`

  const names = everything && nameAll(everything)
  const plantLabel = (plant: Plant) => names?.plants.get(plant.id) ?? plantName(plant)
  const plantLabels = new Set(names?.plants.values())

  const plantRow = (plant: Plant) => (
    <li
      key={plant.id}
      className={`flex flex-wrap items-center gap-x-3 py-2.5 ${itemClass(plant.id)}`}
    >
      <Plate of="plant" id={plant.id} />
      {/* The buttons drop below when the name would get too narrow to read. */}
      <div className="min-w-0 flex-1 basis-36 wrap-anywhere">
        <p
          id={plant.id}
          tabIndex={-1}
          className="font-display text-lg leading-[1.15] font-bold outline-none"
        >
          {plantName(plant)}
        </p>
        {plant.nickname && plant.species && <p className="text-[0.9375rem] text-muted italic">{plant.species}</p>}
      </div>
      <div className="ml-auto flex gap-3">
        <Button
          look="quiet"
          aria-label={`Move ${plantLabel(plant)}`}
          onClick={(event) => open(event, { show: 'move', plant })}
        >
          Move
        </Button>
        <Button
          look="quiet"
          aria-label={`History of ${plantLabel(plant)}`}
          onClick={(event) =>
            open(event, {
              show: 'history',
              of: { kind: 'plant', id: plant.id, name: plantLabel(plant) },
            })
          }
        >
          History
        </Button>
      </div>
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
              {[
                ...potFacts(container, plants),
                container.soil,
                container.hasMossPole && 'Moss pole',
                container.hasDrainage === false && 'No drainage',
              ]
                .filter(Boolean)
                .join('\u00a0· ')}
            </p>
          </div>
          <Button
            look="quiet"
            aria-label={`History of ${label}`}
            onClick={(event) =>
              open(event, {
                show: 'history',
                of: { kind: 'container', id: container.id, name: label },
              })
            }
          >
            History
          </Button>
        </div>
        {plants.length > 0 ? (
          <ul className="mt-3 -mb-2.5 divide-y divide-line border-t border-line">{plants.map(plantRow)}</ul>
        ) : (
          // An unnamed pot already says so in its name.
          container.name && <p className="mt-3 border-t border-line pt-3 text-muted">Empty</p>
        )}
      </li>
    )
  }

  const potless = everything?.plants.filter((plant) => !plant.placement?.container) ?? []
  const empty = everything?.containers.length === 0 && potless.length === 0

  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 py-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-[2rem] leading-[1.1]">Potluck</h1>
        {everything && (
          <>
            <Button
              look={empty ? 'primary' : 'secondary'}
              onClick={(event) => open(event, { show: 'add-pot' })}
            >
              Add a pot
            </Button>
            <Button
              look={empty ? 'secondary' : 'primary'}
              onClick={(event) => open(event, { show: 'add-plant' })}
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

      {everything && panel?.show === 'add-pot' && (
        <AddContainer everything={everything} onDone={done} onCancel={close} />
      )}
      {everything && panel?.show === 'add-plant' && (
        <AddPlant everything={everything} onDone={done} onCancel={close} />
      )}
      {everything && panel?.show === 'move' && (
        <MovePlant plant={panel.plant} everything={everything} onDone={done} onCancel={close} />
      )}
      {everything && panel?.show === 'history' && (
        <History of={panel.of} everything={everything} onClose={close} />
      )}

      {empty && (
        <div className="grid justify-items-center gap-2 px-4 py-12 text-center">
          <Sprout />
          <h2 className="mt-4 text-[1.375rem] leading-[1.15]">Nothing here yet</h2>
          <p className="text-muted">Add a pot first, then the plants that live in it.</p>
        </div>
      )}

      {everything && everything.containers.length > 0 && (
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

      {potless.length > 0 && (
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
        className="pointer-events-none fixed inset-x-4 bottom-4 grid justify-items-center"
      >
        {saved && (
          <p className="max-w-md rounded-control bg-ink px-4 py-3 font-semibold wrap-anywhere text-page">
            {saved.message}
          </p>
        )}
      </div>
    </main>
  )
}
