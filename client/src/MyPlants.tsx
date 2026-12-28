import type { Plant } from '@potluck/shared'
import { useState } from 'react'
import { api } from './api'
import type { FormProps } from './forms'
import { useSharing } from './owners'
import { Button, Checkbox, Form } from './ui'
import { describeContainer, plantName, tellApartBelow } from './words'

/** Short, because the room is in the heading. Two that match also say which pot they're in. */
const namesIn = (plants: Plant[]) =>
  tellApartBelow(
    plants.map((plant) => {
      const { kind, container } = plant.placement ?? {}
      return {
        id: plant.id,
        name: plantName(plant),
        hints: [
          (plant.nickname && plant.species) || '',
          container?.name ?? '',
          container ? describeContainer(container) : kind === 'WATER' ? 'In water' : 'In the ground',
        ],
      }
    }),
  )

/** Picks every plant that's mine at once. Taking one off makes it shared. */
export function MyPlants({ everything, onDone, onCancel }: FormProps) {
  const me = useSharing()?.me
  const [mine, setMine] = useState(
    () => new Set(everything.plants.filter(({ owner }) => owner && owner.id === me?.id).map(({ id }) => id)),
  )
  const rooms = [...everything.locations, { id: undefined, name: 'No room set' }]
    .map(({ id, name }) => {
      const plants = everything.plants
        .filter(({ placement }) => placement?.location?.id === id)
        .sort((a, b) => plantName(a).localeCompare(plantName(b)))
      return { name, plants, names: namesIn(plants) }
    })
    .filter(({ plants }) => plants.length > 0)

  const others = ({ owner }: Plant) => owner !== null && owner.id !== me?.id
  function tick(ids: string[], on: boolean) {
    setMine((now) => new Set(on ? [...now, ...ids] : [...now].filter((id) => !ids.includes(id))))
  }

  async function save() {
    const was = (plant: Plant) => plant.owner !== null && !others(plant)
    await api.setMyPlants({
      add: everything.plants.filter((plant) => mine.has(plant.id) && !was(plant)).map(({ id }) => id),
      remove: everything.plants.filter((plant) => !mine.has(plant.id) && was(plant)).map(({ id }) => id),
    })
    await onDone({
      id: undefined,
      message: `${mine.size === 1 ? '1 plant is' : `${mine.size || 'No'} plants are`} yours.`,
    })
  }

  return (
    <Form title="Which plants are yours?" submit="Save" onSubmit={save} onCancel={onCancel}>
      <p className="-mt-2 text-muted">Anyone can still water and log care for all of them.</p>
      {rooms.map(({ name, plants, names }) => {
        // One tap for the room never takes someone else's.
        const free = plants.filter((plant) => !others(plant)).map(({ id }) => id)
        const all = free.every((id) => mine.has(id))
        return (
          <fieldset key={name} className="min-w-0">
            <legend className="sr-only">{name}</legend>
            <div className="flex min-h-11 items-center gap-3">
              <h3 aria-hidden className="min-w-0 flex-1 text-lg leading-[1.15] wrap-anywhere">
                {name}
              </h3>
              {free.length > 1 && (
                <Button
                  look="quiet"
                  aria-label={`${all ? 'Untick' : 'Tick'} all: ${name}`}
                  onClick={() => tick(free, !all)}
                >
                  {all ? 'Untick all' : 'Tick all'}
                </Button>
              )}
            </div>
            {plants.map((plant) => (
              <Checkbox
                key={plant.id}
                label={names.get(plant.id)?.name ?? ''}
                hint={[names.get(plant.id)?.extra, others(plant) && `${plant.owner?.name}'s now`]
                  .filter(Boolean)
                  .join('\u00a0· ')}
                name="mine"
                value={plant.id}
                checked={mine.has(plant.id)}
                onChange={(e) => tick([plant.id], e.target.checked)}
              />
            ))}
          </fieldset>
        )
      })}
    </Form>
  )
}
