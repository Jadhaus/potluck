import { useEffect, useState } from 'react'
import { api } from './api'
import { Button } from './ui'
import { containerName, dayWords, placementWords, plantName } from './words'

interface Stay {
  id: string
  what: string
  startedOn: string
  endedOn: string | null
}

export type HistoryOf = { kind: 'plant' | 'container'; id: string }

async function load({ kind, id }: HistoryOf): Promise<{ title: string; stays: Stay[] }> {
  if (kind === 'plant') {
    const plant = await api.plant(id)
    return {
      title: plantName(plant),
      stays: plant.history.map((stay) => ({ ...stay, what: placementWords(stay) })),
    }
  }
  const container = await api.container(id)
  return {
    title: containerName(container),
    stays: container.history.map((stay) => ({ ...stay, what: plantName(stay.plant) })),
  }
}

export function History({ of, onClose }: { of: HistoryOf; onClose: () => void }) {
  const [state, setState] = useState<Awaited<ReturnType<typeof load>> | 'loading' | 'failed'>(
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
    <section aria-label="History" className="grid gap-3 rounded-lg border border-line bg-white p-4">
      {state === 'loading' && <p>Loading…</p>}
      {state === 'failed' && <p role="alert">Couldn't load the history. Close it and try again.</p>}
      {typeof state === 'object' && (
        <>
          <h2 className="text-xl font-semibold">{state.title}: history</h2>
          {state.stays.length === 0 && <p>No plants have been in it yet.</p>}
          <ol className="grid gap-2">
            {state.stays.map((stay) => (
              <li key={stay.id}>
                <span className="font-medium">{stay.what}</span>
                <span className="block text-muted">
                  {stay.endedOn
                    ? `${dayWords(stay.startedOn)} to ${dayWords(stay.endedOn)}`
                    : `Since ${dayWords(stay.startedOn)}`}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
      <div>
        <Button onClick={onClose}>Close</Button>
      </div>
    </section>
  )
}
