import { useEffect, useState } from 'react'
import { api, type Everything } from './api'
import { Sheet } from './Sheet'
import { Button, SheetActions } from './ui'
import { dayWords, pastPlace, plantName, potFacts } from './words'

interface Stay {
  id: string
  name: string
  facts: string[]
  startedOn: string
  endedOn: string | null
}

export type HistoryOf = { kind: 'plant' | 'container'; id: string; name: string }

async function load({ kind, id }: HistoryOf, everything: Everything): Promise<Stay[]> {
  if (kind === 'plant') {
    const { history } = await api.plant(id)
    return history.map((stay) => ({ ...stay, ...pastPlace(stay, id, everything) }))
  }
  const { history } = await api.container(id)
  return history.map((stay) => ({ ...stay, name: plantName(stay.plant), facts: [] }))
}

export function History(props: {
  of: HistoryOf
  everything: Everything
  onClose: () => void
}) {
  const { of, everything, onClose } = props
  const [state, setState] = useState<Stay[] | 'loading' | 'failed'>('loading')
  const pot = everything.containers.find((container) => container.id === of.id)
  const about = pot ? potFacts(pot, everything.plants) : []

  useEffect(() => {
    let current = true
    load(of, everything).then(
      (loaded) => current && setState(loaded),
      () => current && setState('failed'),
    )
    return () => {
      current = false
    }
  }, [of, everything])

  return (
    <Sheet title={`${of.name}: history`} onLeave={onClose}>
      {about.length > 0 && <p className="-mt-3 text-muted">{about.join('\u00a0· ')}</p>}
      {state === 'loading' && <p role="status">Loading…</p>}
      {state === 'failed' && <p role="alert">Couldn't load the history. Close it and try again.</p>}
      {typeof state === 'object' && state.length === 0 && <p>No plants have been in it yet.</p>}
      {typeof state === 'object' && state.length > 0 && (
        <ol className="grid gap-3 wrap-anywhere">
          {state.map((stay) => (
            <li key={stay.id}>
              <span className="font-semibold">{stay.name}</span>
              {stay.facts.length > 0 && (
                <span className="block text-muted">{stay.facts.join('\u00a0· ')}</span>
              )}
              <span className="block text-muted">
                {stay.endedOn
                  ? `${dayWords(stay.startedOn)} to ${dayWords(stay.endedOn)}`
                  : `Since ${dayWords(stay.startedOn)}`}
              </span>
            </li>
          ))}
        </ol>
      )}
      <SheetActions>
        <Button onClick={onClose}>Close</Button>
      </SheetActions>
    </Sheet>
  )
}
