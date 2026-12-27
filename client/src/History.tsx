import { useEffect, useState } from 'react'
import { api } from './api'
import { Sheet } from './Sheet'
import { Button, SheetActions } from './ui'
import { dayWords, placementWords, plantName } from './words'

interface Stay {
  id: string
  what: string
  startedOn: string
  endedOn: string | null
}

export type HistoryOf = { kind: 'plant' | 'container'; id: string; name: string }

async function load({ kind, id }: HistoryOf): Promise<Stay[]> {
  if (kind === 'plant') {
    const { history } = await api.plant(id)
    return history.map((stay) => ({ ...stay, what: placementWords(stay) }))
  }
  const { history } = await api.container(id)
  return history.map((stay) => ({ ...stay, what: plantName(stay.plant) }))
}

export function History({ of, onClose }: { of: HistoryOf; onClose: () => void }) {
  const [state, setState] = useState<Stay[] | 'loading' | 'failed'>(
    'loading',
  )

  useEffect(() => {
    let current = true
    load(of).then(
      (loaded) => current && setState(loaded),
      () => current && setState('failed'),
    )
    return () => {
      current = false
    }
  }, [of])

  return (
    <Sheet title={`${of.name}: history`} onLeave={onClose}>
      {state === 'loading' && <p role="status">Loading…</p>}
      {state === 'failed' && <p role="alert">Couldn't load the history. Close it and try again.</p>}
      {typeof state === 'object' && state.length === 0 && <p>No plants have been in it yet.</p>}
      {typeof state === 'object' && state.length > 0 && (
        <ol className="grid gap-2">
          {state.map((stay) => (
            <li key={stay.id}>
              <span className="font-semibold">{stay.what}</span>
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
