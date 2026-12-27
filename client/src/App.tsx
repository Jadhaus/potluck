import type { Container, Plant } from '@potluck/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type Everything } from './api'
import { AddContainer, AddPlant, MovePlant } from './forms'
import { History, type HistoryOf } from './History'
import { Plate, Sprout } from './pictures'
import { Button, card } from './ui'
import { containerName, describeContainer, locationWords, placementWords, plantName } from './words'

const retryDelayMs = 2000

type Panel =
  | { show: 'add-pot' }
  | { show: 'add-plant' }
  | { show: 'move'; plant: Plant }
  | { show: 'history'; of: HistoryOf }

export function App() {
  const [everything, setEverything] = useState<Everything>()
  const [failed, setFailed] = useState(false)
  const [panel, setPanel] = useState<Panel>()
  const panelRef = useRef<HTMLDivElement>(null)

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

  // A panel opens at the top, which can be off screen from a pot far down.
  useEffect(() => {
    if (panel) panelRef.current?.focus()
  }, [panel])

  const close = () => setPanel(undefined)
  async function done() {
    close()
    // Already saved, so a failed reload must not look like a failed save.
    await load().catch(() => setFailed(true))
  }

  const plantRow = (plant: Plant) => (
    <li key={plant.id} className="flex flex-wrap items-center gap-x-3 py-2.5">
      <Plate of="plant" id={plant.id} />
      {/* The buttons drop below when the name would get too narrow to read. */}
      <div className="min-w-0 flex-1 basis-36 wrap-anywhere">
        <p className="font-display text-lg leading-[1.15] font-bold">{plantName(plant)}</p>
        {plant.nickname && plant.species && <p className="text-[0.9375rem] text-muted italic">{plant.species}</p>}
      </div>
      <div className="ml-auto flex gap-3">
        <Button
          look="quiet"
          aria-label={`Move ${plantName(plant)}`}
          onClick={() => setPanel({ show: 'move', plant })}
        >
          Move
        </Button>
        <Button
          look="quiet"
          aria-label={`History of ${plantName(plant)}`}
          onClick={() => setPanel({ show: 'history', of: { kind: 'plant', id: plant.id } })}
        >
          History
        </Button>
      </div>
    </li>
  )

  const potCard = (container: Container, plants: Plant[]) => (
    <li key={container.id} className={card}>
      <div className="flex items-center gap-3">
        <Plate of="pot" id={container.id} />
        <div className="min-w-0 flex-1 wrap-anywhere">
          <h3 className="text-xl leading-[1.15]">{containerName(container)}</h3>
          <p className="mt-0.5 text-[0.9375rem] text-muted">
            {[
              container.name && describeContainer(container),
              container.location && locationWords(container.location),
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
          aria-label={`History of ${containerName(container)}`}
          onClick={() => setPanel({ show: 'history', of: { kind: 'container', id: container.id } })}
        >
          History
        </Button>
      </div>
      {plants.length > 0 ? (
        <ul className="mt-3 -mb-2.5 divide-y divide-line border-t border-line">{plants.map(plantRow)}</ul>
      ) : (
        <p className="mt-3 border-t border-line pt-3 text-muted">Empty</p>
      )}
    </li>
  )

  const potless = everything?.plants.filter((plant) => !plant.placement?.container) ?? []
  const empty = everything?.containers.length === 0 && potless.length === 0
  const form = everything && { everything, onDone: done, onCancel: close }

  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 py-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-[2rem] leading-[1.1]">Potluck</h1>
        {everything && (
          <>
            <Button
              look={empty ? 'primary' : 'secondary'}
              onClick={() => setPanel({ show: 'add-pot' })}
            >
              Add a pot
            </Button>
            <Button
              look={empty ? 'secondary' : 'primary'}
              onClick={() => setPanel({ show: 'add-plant' })}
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
        !everything && <p role="status">Loading…</p>
      )}

      {panel && form && (
        <div ref={panelRef} tabIndex={-1} className="scroll-mt-4 outline-none">
          {panel.show === 'add-pot' && <AddContainer {...form} />}
          {panel.show === 'add-plant' && <AddPlant {...form} />}
          {panel.show === 'move' && <MovePlant key={panel.plant.id} plant={panel.plant} {...form} />}
          {panel.show === 'history' && (
            <History key={panel.of.id} of={panel.of} onClose={close} />
          )}
        </div>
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
    </main>
  )
}
