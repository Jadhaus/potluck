import type { CareEntry, Location } from '@potluck/shared'
import { useState } from 'react'
import { api, ApiError, type Everything } from './api'
import { target, type Subject } from './care'
import { DayField, read, type FormProps } from './forms'
import { Checkbox, Form, SelectField } from './ui'
import { agoWords, careWords, listPlants, lowerFirst, nameAll, plantsIn, today } from './words'

interface Item {
  id: string
  of: Subject
  name: string
  /** What's in the pot, when its name doesn't say. */
  inside: string
  room: Location | null
  lastWatering: CareEntry | null
}

const roomKinds = ['WATER', 'FERTILIZE'] as const
const noRoom = 'NONE'

export const hasCare = ({ containers, plants }: Everything) =>
  plants.some((plant) => !plant.placement?.container) || containers.some((pot) => pot.plants.length)

/** Every pot with a plant in it, and every plant with no pot. */
function listItems(everything: Everything): Item[] {
  const names = nameAll(everything)
  const plantNames = new Set(names.plants.values())
  const pots = everything.containers
    .filter((pot) => plantsIn(pot.id, everything.plants).length > 0)
    .map((pot) => {
      const name = names.pots.get(pot.id) ?? ''
      return {
        id: pot.id,
        of: { pot },
        name: plantNames.has(name) ? `${name} (pot)` : name,
        inside: pot.name ? listPlants(plantsIn(pot.id, everything.plants)) : '',
        room: pot.location,
        lastWatering: pot.lastWatering,
      }
    })
  const potless = everything.plants
    .filter((plant) => !plant.placement?.container)
    .map((plant) => ({
      id: plant.id,
      of: { plant },
      name: names.plants.get(plant.id) ?? '',
      inside: '',
      room: plant.placement?.location ?? null,
      lastWatering: plant.lastWatering,
    }))
  return [...pots, ...potless]
}

/** Everything in the room starts ticked, except what was already watered that day. */
export function LogRoom({ everything, onDone, onCancel }: FormProps) {
  const items = listItems(everything)
  const rooms = [
    ...everything.locations.map(({ id, name }) => ({ id, name })),
    { id: noRoom, name: 'No room set' },
  ]
    .map((room) => ({
      ...room,
      items: items.filter((item) => (item.room?.id ?? noRoom) === room.id),
    }))
    .filter((room) => room.items.length > 0)

  const [roomId, setRoomId] = useState(rooms.length === 1 ? rooms[0]!.id : '')
  const [kinds, setKinds] = useState<(typeof roomKinds)[number][]>(['WATER'])
  const [day, setDay] = useState(today)
  /** Only what someone ticked or unticked themselves. */
  const [picked, setPicked] = useState<Record<string, boolean>>({})

  const room = rooms.find(({ id }) => id === roomId)
  const already = (item: Item) => kinds.includes('WATER') && item.lastWatering?.on === day
  const isTicked = (item: Item) => picked[item.id] ?? !already(item)
  const ticked = room?.items.filter(isTicked) ?? []

  async function save(data: FormData) {
    if (kinds.length === 0) throw new ApiError('Tick at least one thing you did.')
    if (!room || ticked.length === 0) throw new ApiError('Tick at least one pot or plant.')
    await api.logCare({
      to: ticked.map((item) => target(item.of)),
      kinds,
      on: read(data, 'on') ?? '',
    })
    const done = kinds.map((kind) => lowerFirst(careWords[kind])).join(' and ')
    await onDone({ id: 'log-room', message: `${room.name}: ${ticked.length} ${done}.` })
  }

  return (
    <Form
      title="Log care for a room"
      submit={ticked.length > 0 ? `Save care for ${ticked.length}` : 'Save care'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <SelectField
        label="Room"
        name="room"
        required
        value={roomId}
        onChange={(e) => setRoomId(e.target.value)}
      >
        <option value="">Choose a room</option>
        {rooms.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectField>
      <fieldset>
        <legend className="mb-1 font-semibold">What did you do?</legend>
        <div className="grid grid-cols-2 gap-x-3">
          {roomKinds.map((kind) => (
            <Checkbox
              key={kind}
              label={careWords[kind]}
              name="kinds"
              value={kind}
              checked={kinds.includes(kind)}
              onChange={() => setKinds(roomKinds.filter((k) => (k === kind) !== kinds.includes(k)))}
            />
          ))}
        </div>
      </fieldset>
      <DayField label="Day" onChange={(e) => setDay(e.target.value)} />
      {room && (
        <fieldset>
          <legend className="font-semibold">Untick anything you skipped</legend>
          {room.items.some(already) && (
            <p className="text-muted">Anything already watered that day starts unticked.</p>
          )}
          <div className="mt-1 grid gap-1">
            {room.items.map((item) => (
              <Checkbox
                key={item.id}
                label={item.name}
                hint={[
                  item.inside,
                  item.lastWatering && `Last watered ${agoWords(item.lastWatering.on)}`,
                ]
                  .filter(Boolean)
                  .join('\u00a0· ')}
                name="items"
                value={item.id}
                checked={isTicked(item)}
                onChange={(e) => setPicked({ ...picked, [item.id]: e.target.checked })}
              />
            ))}
          </div>
        </fieldset>
      )}
    </Form>
  )
}
