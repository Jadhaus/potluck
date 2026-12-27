import type { Container, Plant } from '@potluck/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type Everything } from './api'
import { AddContainer, AddPlant, MovePlant } from './forms'
import { History, type HistoryOf } from './History'
import { Button } from './ui'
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
    <li key={plant.id} className="flex items-center gap-2 py-2">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{plantName(plant)}</p>
        {plant.nickname && plant.species && <p className="text-muted italic">{plant.species}</p>}
      </div>
      <Button
        aria-label={`Move ${plantName(plant)}`}
        onClick={() => setPanel({ show: 'move', plant })}
      >
        Move
      </Button>
      <Button
        aria-label={`History of ${plantName(plant)}`}
        onClick={() => setPanel({ show: 'history', of: { kind: 'plant', id: plant.id } })}
      >
        History
      </Button>
    </li>
  )

  const potCard = (container: Container, plants: Plant[]) => (
    <li key={container.id} className="rounded-lg border border-line bg-white p-4">
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <h3 className="text-lg font-semibold">{containerName(container)}</h3>
          <p className="text-muted">
            {[
              container.name && describeContainer(container),
              container.location && locationWords(container.location),
              container.soil,
              container.hasMossPole && 'Moss pole',
              container.hasDrainage === false && 'No drainage',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <Button
          aria-label={`History of ${containerName(container)}`}
          onClick={() => setPanel({ show: 'history', of: { kind: 'container', id: container.id } })}
        >
          History
        </Button>
      </div>
      {plants.length > 0 ? (
        <ul className="mt-2 divide-y divide-line">{plants.map(plantRow)}</ul>
      ) : (
        <p className="mt-2">Empty</p>
      )}
    </li>
  )

  const potless = everything?.plants.filter((plant) => !plant.placement?.container) ?? []
  const form = everything && { everything, onDone: done, onCancel: close }

  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 py-8">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-3xl font-semibold tracking-tight">Potluck</h1>
        {everything && (
          <>
            <Button onClick={() => setPanel({ show: 'add-pot' })}>Add a pot</Button>
            <Button primary onClick={() => setPanel({ show: 'add-plant' })}>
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

      {everything && everything.containers.length + potless.length === 0 && (
        <p>Nothing here yet. Add a pot first, then the plants that live in it.</p>
      )}

      {everything && everything.containers.length > 0 && (
        <section aria-labelledby="pots" className="grid gap-3">
          <h2 id="pots" className="text-xl font-semibold">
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
          <h2 id="potless" className="text-xl font-semibold">
            Not in a pot
          </h2>
          <ul className="grid gap-3">
            {potless.map((plant) => (
              <li key={plant.id} className="rounded-lg border border-line bg-white px-4 py-2">
                {plant.placement && <p className="text-muted">{placementWords(plant.placement)}</p>}
                <ul>{plantRow(plant)}</ul>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
