import type { ContainerDetail, Placement, Plant, PlantDetail } from '@potluck/shared'
import { useEffect, useState, type ReactNode } from 'react'
import { api, type Everything } from './api'
import { Sheet } from './Sheet'
import { Button, SheetActions } from './ui'
import { pastPlace, plantName, potDetails, stayWords } from './words'

function useLoaded<T>(get: (id: string) => Promise<T>, id: string) {
  const [state, setState] = useState<T | 'loading' | 'failed'>('loading')
  useEffect(() => {
    let current = true
    get(id).then(
      (loaded) => current && setState(loaded),
      () => current && setState('failed'),
    )
    return () => {
      current = false
    }
  }, [get, id])
  return state
}

interface DetailsProps {
  name: string
  everything: Everything
  onEdit: () => void
  onClose: () => void
}

const line = 'flex items-center gap-3 wrap-anywhere'

/** What's known about a plant and everywhere it has been. */
export function PlantDetails(
  props: DetailsProps & {
    plant: Plant
    onCorrect: (history: Placement[], stay: Placement) => void
    onRemove: (history: Placement[]) => void
  },
) {
  const { plant, everything } = props
  const state = useLoaded<PlantDetail>(api.plant, plant.id)
  const history = typeof state === 'object' ? state.history : undefined
  const stays = history?.map((stay) => ({ stay, ...pastPlace(stay, plant.id, everything) })) ?? []
  const correct = stays.map(({ stay, name }) => `Correct ${name}, ${stayWords(stay)}`)

  return (
    <Frame
      {...props}
      about={plant.nickname ? (plant.species ?? '') : ''}
      state={state}
      onRemove={history && (() => props.onRemove(history))}
    >
      {stays.map(({ stay, name, facts }, i) => (
        <li key={stay.id} className={line}>
          <div className="min-w-0 flex-1">
            <span className="font-semibold">{name}</span>
            {facts.length > 0 && (
              <span className="block text-muted">{facts.join('\u00a0· ')}</span>
            )}
            <span className="block text-muted">{stayWords(stay)}</span>
          </div>
          <Button
            look="quiet"
            aria-label={
              // Two moves on one day can read the same.
              correct.indexOf(correct[i]!) === correct.lastIndexOf(correct[i]!)
                ? correct[i]
                : `${correct[i]}, number ${i + 1}`
            }
            onClick={() => history && props.onCorrect(history, stay)}
          >
            Correct
          </Button>
        </li>
      ))}
    </Frame>
  )
}

/** What's known about a pot and every plant that has lived in it. */
export function PotDetails(
  props: DetailsProps & {
    pot: Everything['containers'][number]
    onAddPlant: () => void
    onRemove: (history: ContainerDetail['history']) => void
  },
) {
  const { pot, everything } = props
  const state = useLoaded<ContainerDetail>(api.container, pot.id)
  const history = typeof state === 'object' ? state.history : undefined

  return (
    <Frame
      {...props}
      about={potDetails(pot, everything.plants)}
      action={
        <Button className="justify-self-start" onClick={props.onAddPlant}>
          Add a plant to it
        </Button>
      }
      state={state}
      onRemove={history && (() => props.onRemove(history))}
    >
      {history?.map((stay) => (
        <li key={stay.id} className={line}>
          <div>
            <span className="font-semibold">{plantName(stay.plant)}</span>
            <span className="block text-muted">{stayWords(stay)}</span>
          </div>
        </li>
      ))}
    </Frame>
  )
}

function Frame(props: {
  name: string
  about: string
  action?: ReactNode
  state: { history: unknown[] } | 'loading' | 'failed'
  onEdit: () => void
  /** Missing until the history is here, because removing says what will be lost. */
  onRemove: (() => void) | undefined
  onClose: () => void
  children: ReactNode
}) {
  const { state } = props
  return (
    <Sheet title={props.name} onLeave={props.onClose}>
      {props.about && <p className="-mt-3 wrap-anywhere text-muted">{props.about}</p>}
      {props.action}
      <h3 className="text-lg leading-[1.15]">History</h3>
      {state === 'loading' && <p role="status">Loading…</p>}
      {state === 'failed' && <p role="alert">Couldn't load the history. Close this and try again.</p>}
      {typeof state === 'object' && state.history.length === 0 && (
        <p>No plants have been in it yet.</p>
      )}
      {typeof state === 'object' && state.history.length > 0 && (
        <ol className="grid gap-3">{props.children}</ol>
      )}
      <SheetActions>
        <Button onClick={props.onEdit}>Edit</Button>
        <Button disabled={!props.onRemove} onClick={props.onRemove}>
          Remove
        </Button>
        <Button className="ml-auto" onClick={props.onClose}>
          Close
        </Button>
      </SheetActions>
    </Sheet>
  )
}
