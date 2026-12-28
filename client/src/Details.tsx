import type { CareEntry, ContainerDetail, Placement, Plant, PlantDetail } from '@potluck/shared'
import { useEffect, useState, type ReactNode } from 'react'
import { api, type Everything } from './api'
import { Icon } from './pictures'
import { NextUp } from './schedule'
import { Sheet } from './Sheet'
import { Button, SheetActions, wholeRow } from './ui'
import {
  careName,
  dayWords,
  lastCare,
  nameAll,
  numbered,
  pastPlace,
  plantName,
  plantsIn,
  potDetails,
  stayWords,
} from './words'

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
  onLogCare: () => void
  onSchedule: (plant: Plant) => void
  onSeason: () => void
  onGuide: (plant: Plant) => void
  onCorrectCare: OnCorrectCare
  onEdit: () => void
  onClose: () => void
  /** When closing goes back to other details. */
  closeWords?: string
}

const line = 'flex items-center gap-3 wrap-anywhere'
const fewEntries = 5

type OnCorrectCare = (entry: CareEntry) => void

/** The latest of each kind, then the entries themselves. */
function Care(props: {
  care: CareEntry[]
  /** Which pot it was, on a plant's list. */
  where?: (entry: CareEntry) => string | undefined
  onCorrect: OnCorrectCare
}) {
  const { care, where, onCorrect } = props
  const [all, setAll] = useState(false)
  const latest = lastCare(care)
  const labels = numbered(care.map((entry) => `Correct ${careName(entry)}, ${dayWords(entry.on)}`))

  if (care.length === 0) return <p>Nothing logged yet.</p>
  return (
    <>
      {latest.length > 0 && latest.length < care.length && <p className="wrap-anywhere">{latest.join('\u00a0· ')}</p>}
      <ol className="grid gap-3">
        {care.slice(0, all ? undefined : fewEntries).map((entry, i) => (
          <li key={entry.id} className={line}>
            <div className="min-w-0 flex-1">
              <span className="font-semibold">{careName(entry)}</span>
              <span className="block text-muted">
                {[dayWords(entry.on), entry.by && `by ${entry.by.name}`, entry.amountMl && `${entry.amountMl} ml`, where?.(entry)]
                  .filter(Boolean)
                  .join('\u00a0· ')}
              </span>
              {entry.notes && <span className="block">{entry.notes}</span>}
            </div>
            <Button look="quiet" aria-label={labels[i]} onClick={() => onCorrect(entry)}>
              Correct
            </Button>
          </li>
        ))}
      </ol>
      {!all && care.length > fewEntries && (
        <Button look="quiet" className="justify-self-start" onClick={() => setAll(true)}>
          Show all {care.length}
        </Button>
      )}
    </>
  )
}

/** What's known about a plant, its care, and everywhere it has been. */
export function PlantDetails(
  props: DetailsProps & {
    plant: Plant
    /** Missing when it has no pot. */
    onPot: (() => void) | undefined
    onMove: () => void
    onCorrect: (history: Placement[], stay: Placement) => void
    onRemove: (detail: PlantDetail) => void
  },
) {
  const { plant, everything } = props
  const state = useLoaded<PlantDetail>(api.plant, plant.id)
  const detail = typeof state === 'object' ? state : undefined
  const stays =
    detail?.history.map((stay) => ({ stay, ...pastPlace(stay, plant.id, everything) })) ?? []
  const correct = numbered(stays.map(({ stay, name }) => `Correct ${name}, ${stayWords(stay)}`))

  const potId = plant.placement?.container?.id

  function whichPot({ container }: CareEntry) {
    if (!container) return undefined
    if (container.id === plant.placement?.container?.id) return 'Its pot'
    return pastPlace({ kind: 'CONTAINER', container, location: container.location }, plant.id, everything)
      .name
  }

  return (
    <Frame
      {...props}
      about={plant.nickname ? (plant.species ?? '') : ''}
      action={
        <>
          <Button onClick={props.onMove}>Move</Button>
          {props.onPot && <Button onClick={props.onPot}>See its pot</Button>}
        </>
      }
      state={state}
      onRemove={detail && (() => props.onRemove(detail))}
    >
      {detail && (
        <NextUp
          {...props}
          next={detail.next}
          together={potId ? plantsIn(potId, everything.plants) : [plant]}
          shown={plant.placement?.kind === 'GROUND' ? [] : [plant]}
          season={everything.season}
        />
      )}
      <h3 className={heading}>Care so far</h3>
      {detail && <Care care={detail.care} where={whichPot} onCorrect={props.onCorrectCare} />}
      <h3 className={heading}>Where it has lived</h3>
      <ol className="grid gap-3">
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
              aria-label={correct[i]}
              onClick={() => detail && props.onCorrect(detail.history, stay)}
            >
              Correct
            </Button>
          </li>
        ))}
      </ol>
    </Frame>
  )
}

/** What's known about a pot, its care, and every plant that has lived in it. */
export function PotDetails(
  props: DetailsProps & {
    pot: Everything['containers'][number]
    onAddPlant: () => void
    onPlant: (plant: Plant) => void
    onRemove: (detail: ContainerDetail) => void
  },
) {
  const { pot, everything } = props
  const state = useLoaded<ContainerDetail>(api.container, pot.id)
  const inside = plantsIn(pot.id, everything.plants)
  const names = nameAll(everything)
  const detail = typeof state === 'object' ? state : undefined

  return (
    <Frame
      {...props}
      about={potDetails(pot, everything.plants)}
      action={<Button onClick={props.onAddPlant}>Add a plant to it</Button>}
      state={state}
      onRemove={detail && (() => props.onRemove(detail))}
      top={
        inside.length > 0 && (
          <>
            <h3 className={heading}>In this pot</h3>
            <ul className="-mt-2 divide-y divide-line">
              {inside.map((plant) => (
                <li key={plant.id} className="relative flex min-h-12 items-center gap-3 py-1.5">
                  <button
                    type="button"
                    aria-label={names.plants.get(plant.id)}
                    className={`min-w-0 flex-1 font-semibold wrap-anywhere ${wholeRow}`}
                    onClick={() => props.onPlant(plant)}
                  >
                    {plantName(plant)}
                  </button>
                  <Icon of="more" className="size-5 shrink-0 text-muted" />
                </li>
              ))}
            </ul>
          </>
        )
      }
    >
      {detail?.next && (
        <NextUp {...props} next={detail.next} together={inside} shown={inside} season={everything.season} />
      )}
      <h3 className={heading}>Care so far</h3>
      {detail && <Care care={detail.care} onCorrect={props.onCorrectCare} />}
      <h3 className={heading}>Plants that have lived in it</h3>
      {detail?.history.length === 0 && <p>None yet.</p>}
      <ol className="grid gap-3">
        {detail?.history.map((stay) => (
          <li key={stay.id} className={line}>
            <div>
              <span className="font-semibold">{plantName(stay.plant)}</span>
              <span className="block text-muted">{stayWords(stay)}</span>
            </div>
          </li>
        ))}
      </ol>
    </Frame>
  )
}

const heading = 'text-lg leading-[1.15]'

function Frame(props: {
  name: string
  about: string
  action: ReactNode
  state: object | 'loading' | 'failed'
  onLogCare: () => void
  onEdit: () => void
  /** Missing until the history is here, because removing says what will be lost. */
  onRemove: (() => void) | undefined
  onClose: () => void
  closeWords?: string
  /** What's already known, so it needn't wait for the history. */
  top?: ReactNode
  children: ReactNode
}) {
  const { state } = props
  return (
    <Sheet title={props.name} onLeave={props.onClose}>
      {props.about && <p className="-mt-3 wrap-anywhere text-muted">{props.about}</p>}
      <div className="flex flex-wrap gap-3">
        <Button look="primary" onClick={props.onLogCare}>
          Log care
        </Button>
        {props.action}
      </div>
      {props.top}
      {state === 'loading' && <p role="status">Loading…</p>}
      {state === 'failed' && <p role="alert">Couldn't load the history. Close this and try again.</p>}
      {typeof state === 'object' && props.children}
      <SheetActions>
        <Button onClick={props.onEdit}>Edit</Button>
        <Button disabled={!props.onRemove} onClick={props.onRemove}>
          Remove
        </Button>
        <Button className="ml-auto" onClick={props.onClose}>
          {props.closeWords ?? 'Close'}
        </Button>
      </SheetActions>
    </Sheet>
  )
}
