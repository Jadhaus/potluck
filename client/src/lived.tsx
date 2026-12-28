import type { Placement, Plant } from '@potluck/shared'
import { useEffect, useState } from 'react'
import type { Everything } from './api'
import { Button, Fold } from './ui'
import { numbered, pastPlace, stayWords } from './words'

export function useLoaded<T>(get: (id: string) => Promise<T>, id: string) {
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

/** Everywhere a plant has been, newest first. */
export function Lived(props: {
  plant: Plant
  history: Placement[]
  everything: Everything
  /** Missing for a plant that's gone. */
  onCorrect?: (stay: Placement) => void
}) {
  const { plant, history, everything, onCorrect } = props
  const stays = history.map((stay) => ({ stay, ...pastPlace(stay, plant.id, everything) }))
  const correct = numbered(stays.map(({ stay, name }) => `Correct ${name}, ${stayWords(stay)}`))
  return (
    <Fold as="h3" title="Where it has lived" value={stays.length === 1 ? '1 place' : `${stays.length} places`}>
      <ol className="grid gap-3">
        {stays.map(({ stay, name, facts }, i) => (
          <li key={stay.id} className="flex items-center gap-3 wrap-anywhere">
            <div className="min-w-0 flex-1">
              <span className="font-semibold">{name}</span>
              {facts.length > 0 && <span className="block text-muted">{facts.join('\u00a0· ')}</span>}
              <span className="block text-muted">
                {[stayWords(stay), stay.withClaude && 'logged with Claude'].filter(Boolean).join('\u00a0· ')}
              </span>
            </div>
            {onCorrect && (
              <Button look="quiet" aria-label={correct[i]} onClick={() => onCorrect(stay)}>
                Correct
              </Button>
            )}
          </li>
        ))}
      </ol>
    </Fold>
  )
}
