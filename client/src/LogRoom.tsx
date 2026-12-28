import type { CareEntry, CareInput, Location, Plant } from '@potluck/shared'
import { useEffect, useRef, useState } from 'react'
import { api, ApiError, type Everything } from './api'
import { target, type Subject } from './care'
import { DayField, read, type FormProps } from './forms'
import { useMe } from './owners'
import { Checkbox, Form, SelectField } from './ui'
import {
  careWords,
  describeContainer,
  listPlants,
  lowerFirst,
  nameAll,
  plantName,
  plantsIn,
  recentWords,
  tellApartBelow,
  today,
} from './words'

export interface Item {
  id: string
  of: Subject
  name: string
  /** Shorter, for a list under its room's name. `extra` is set when another there reads the same. */
  short: { name: string; extra: string }
  /** What's in the pot, when its name doesn't say. */
  inside: string
  room: Location | null
  lastWatering: CareEntry | null
}

const roomKinds = ['WATER', 'FERTILIZE'] as const
const noRoom = 'NONE'

/** The one plant a row is known by. It opens that plant, which links to its pot. */
export function onlyPlant(of: Subject, plants: Plant[]): Plant | undefined {
  if ('plant' in of) return of.plant
  const inside = plantsIn(of.pot.id, plants)
  return !of.pot.name && inside.length === 1 ? inside[0] : undefined
}

/** Every pot with a plant in it, and every plant with no pot. */
export function listItems(everything: Everything): Item[] {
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
  const items = [...pots, ...potless]
  const roomIds = new Set(items.map(({ room }) => room?.id))
  const short = new Map(
    [...roomIds].flatMap((roomId) => [
      ...tellApartBelow(
        items
          .filter(({ room }) => room?.id === roomId)
          .map(({ id, of }) => ({
            id,
            name:
              'pot' in of
                ? (of.pot.name ?? listPlants(plantsIn(id, everything.plants)))
                : plantName(of.plant),
            hints: [
              'pot' in of
                ? describeContainer(of.pot)
                : of.plant.placement?.kind === 'WATER'
                  ? 'In water'
                  : 'In the ground',
            ],
          })),
      ),
    ]),
  )
  return items.map((item) => ({ ...item, short: short.get(item.id)! }))
}

/**
 * Everything in the room starts ticked, except what was already watered that day. From Today,
 * only what's due does.
 */
export function LogRoom(props: FormProps & { from?: { roomId: string; due?: string[] } }) {
  const { everything, onDone, onCancel, from } = props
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

  const [roomId, setRoomId] = useState(
    from ? from.roomId || noRoom : rooms.length === 1 ? rooms[0]!.id : '',
  )
  const [kinds, setKinds] = useState<(typeof roomKinds)[number][]>(['WATER'])
  const [day, setDay] = useState(today)
  /** Only what someone ticked or unticked themselves. */
  const [picked, setPicked] = useState<Record<string, boolean>>({})

  // The list only knows the latest watering, so an earlier day has to be looked up.
  const [found, setFound] = useState<{ day: string; ids: string[] | 'failed' }>()
  const earlier = day !== '' && day !== today()
  useEffect(() => {
    if (!earlier) return
    let stopped = false
    const show = (ids: string[] | 'failed') => {
      if (!stopped) setFound({ day, ids })
    }
    api.wateredOn(day).then(show, () => show('failed'))
    return () => {
      stopped = true
    }
  }, [day, earlier])
  const lookup = earlier && kinds.includes('WATER') ? (found?.day === day ? found.ids : 'busy') : []

  const room = rooms.find(({ id }) => id === roomId)
  const already = (item: Item) =>
    kinds.includes('WATER') &&
    (item.lastWatering?.on === day || (Array.isArray(lookup) && lookup.includes(item.id)))
  const due = from && (from.roomId || noRoom) === roomId ? from.due : undefined
  const isTicked = (item: Item) =>
    picked[item.id] ?? (!already(item) && (!due || due.includes(item.id)))
  const ticked = room?.items.filter(isTicked) ?? []

  const me = useMe()
  const seen = useRef<string[]>([])
  const [news, setNews] = useState<Record<string, CareEntry>>({})

  /** Its last watering, counting any that only turned up when saving. */
  function wateredWords({ id, lastWatering }: Item): string | null {
    const newer = news[id]
    const last = newer && (!lastWatering || newer.on >= lastWatering.on) ? newer : lastWatering
    return last && recentWords(last, me)
  }

  /** Asks when someone else got to any of them since the list loaded. */
  async function log(input: CareInput): Promise<void> {
    try {
      await api.logCare({ ...input, seen: seen.current })
    } catch (err) {
      if (!(err instanceof ApiError && err.already)) throw err
      seen.current.push(...err.already.map(({ entry }) => entry.id))
      const waterings = err.already.filter(({ entry }) => entry.kind !== 'FERTILIZE')
      setNews((now) => ({
        ...now,
        ...Object.fromEntries(waterings.map(({ to, entry }) => [to, entry])),
      }))
      const unexpected = err.already.filter(({ to, entry }) => {
        const item = items.find(({ id }) => id === to)
        return entry.kind === 'FERTILIZE' || !item || !already(item)
      })
      // They were shown as watered, and ticked anyway.
      if (unexpected.length === 0) return log(input)
      const ids = new Set(unexpected.map(({ to }) => to))
      const names = items.filter(({ id }) => ids.has(id)).map(({ name }) => name)
      const [few, more] = [names.slice(0, 3), names.length - 3]
      const which = new Intl.ListFormat('en').format(more > 0 ? [...few, `${more} more`] : few)
      const one = names.length === 1
      const [only, ...rest] = kinds
      if (only && rest.length === 0) {
        setPicked((now) => ({ ...now, ...Object.fromEntries([...ids].map((id) => [id, false])) }))
        const done = lowerFirst(careWords[only])
        throw new ApiError(
          `${which} ${one ? 'was' : 'were'} already ${done} that day, so ${one ? "it's" : "they're"} unticked now. Check, then save again.`,
        )
      }
      throw new ApiError(
        `Some of this was already done that day for ${which}. Untick ${one ? 'it' : 'them'}, or save again to log it anyway.`,
      )
    }
  }

  async function save(data: FormData) {
    if (kinds.length === 0) throw new ApiError('Tick at least one thing you did.')
    if (!room || ticked.length === 0) throw new ApiError('Tick at least one pot or plant.')
    if (lookup === 'busy') {
      throw new ApiError('Still checking what was already watered that day. Try again in a moment.')
    }
    await log({
      to: ticked.map((item) => target(item.of)),
      kinds,
      on: read(data, 'on') ?? '',
    })
    const done = kinds.map((kind) => lowerFirst(careWords[kind])).join(' and ')
    await onDone({ id: undefined, message: `${room.name}: ${ticked.length} ${done}.` })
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
          {due && (
            <p className="text-muted">What's due for water today starts ticked.</p>
          )}
          {room.items.some(already) && (
            <p className="text-muted">Anything already watered that day starts unticked.</p>
          )}
          {lookup === 'failed' && (
            <p role="alert" className="font-semibold text-warning">
              Couldn't check what was already watered that day, so look before you save.
            </p>
          )}
          <div className="mt-1 grid gap-1">
            {room.items.map((item) => (
              <Checkbox
                key={item.id}
                label={item.short.name}
                hint={[item.inside, item.short.extra, wateredWords(item)]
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
