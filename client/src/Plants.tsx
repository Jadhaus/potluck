import { guide, type Container, type Photo, type Plant } from '@potluck/shared'
import type { MouseEvent, ReactNode } from 'react'
import type { Everything } from './api'
import type { Subject } from './care'
import type { Saved } from './forms'
import { listItems, onlyPlant, type Item } from './LogRoom'
import { belongs, ChooseMine, useMe, useSharing, whoseWords, type Whose } from './owners'
import type { Panel } from './Panel'
import { latestPhoto } from './photos'
import { Icon, Plate } from './pictures'
import { problemFacts } from './Problems'
import { nextWords } from './schedule'
import { Button, card, Chip, Chips, wholeRow } from './ui'
import { agoWords, capital, listPlants, nameAll, plantsIn, potFacts, recentWords } from './words'

/**
 * What the list is narrowed to: a room, or whose plants they are. No room means all of them, and
 * '' is "No room set".
 */
export interface Find {
  text: string
  room?: string
  whose?: Whose
}

const noRoom = { id: '', name: 'No room set' }
/** Shorter lists are quicker to look through than to search. */
const searchFrom = 6

const plain = (words: string) =>
  words
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

/** The row a plant or pot is on. A plant in a pot is on its pot's. */
export function rowOf(id: string | undefined, { containers, plants }: Everything) {
  const plant = plants.find((one) => one.id === id)
  if (plant) return plant.placement?.container?.id ?? plant.id
  return containers.find((one) => one.id === id)?.id
}

/** Every plant and pot by room, one row for each thing that gets watered. */
export function Plants(props: {
  everything: Everything
  find: Find
  onFind: (find: Find) => void
  saved: Saved | undefined
  /** A watering that wasn't saved. */
  trouble: { id: string; message: string } | undefined
  open: (event: MouseEvent<HTMLElement>, panel: Panel) => void
  onWater: (of: Subject) => void
}) {
  const { everything, find, onFind, saved, trouble, open, onWater } = props
  const { containers, plants, locations } = everything
  const names = nameAll(everything)
  const me = useMe()
  const sharing = useSharing()
  const whose = (sharing && find.whose) || 'ALL'
  const isTheirs = (plants: Plant[]) => !sharing || belongs(plants, whose, sharing.me)
  const items = listItems(everything)
  const vacant = containers.filter(({ id }) => plantsIn(id, plants).length === 0)

  const used = new Set([
    ...items.map(({ room }) => room?.id ?? noRoom.id),
    ...vacant.map(({ location }) => location?.id ?? noRoom.id),
  ])
  const rooms = [...locations, noRoom].filter(({ id }) => used.has(id))
  const room = rooms.find(({ id }) => id === find.room)
  const isHere = (id: string | undefined) => !room || room.id === (id ?? noRoom.id)

  const wanted = plain(find.text).split(/\s+/).filter(Boolean)
  const matches = (...known: (string | null | undefined)[]) => {
    const all = plain(known.filter(Boolean).join(' '))
    return wanted.every((word) => all.includes(word))
  }
  const matching = ({ id, of, room }: Item): Plant[] => {
    const [potName, inside] = 'pot' in of ? [of.pot.name, plantsIn(id, plants)] : ['', [of.plant]]
    return inside.filter((plant) =>
      matches(
        plant.nickname,
        plant.species,
        plant.guide && guide[plant.guide].name,
        potName,
        (room ?? noRoom).name,
      ),
    )
  }

  /** What a search matched, when the row's name doesn't say. */
  const whyFound = ({ species, guide: key }: Plant, name: string) => {
    if (wanted.length === 0 || matches(name)) return undefined
    return [key && capital(guide[key].name), species].find((known) => known && matches(name, known))
  }

  const shown = items
    .map((item) => ({ item, found: matching(item) }))
    .filter(({ item, found }) => found.length > 0 && isHere(item.room?.id))
    .filter(({ item: { id, of } }) => isTheirs('pot' in of ? plantsIn(id, plants) : [of.plant]))
    .sort((a, b) => a.item.short.name.localeCompare(b.item.short.name))
  const shownVacant = vacant.filter(
    (pot) =>
      whose === 'ALL' &&
      isHere(pot.location?.id) &&
      matches(pot.name, 'empty pot', (pot.location ?? noRoom).name),
  )
  const count = shown.length + shownVacant.length

  const row = (props: {
    id: string
    of: 'pot' | 'plant'
    name: string
    /** The same, but never the same as another row's. */
    label: string
    facts: (string | false | null | undefined)[]
    /** When it's next needed, on a line of its own so a long name for the pot can't split it. */
    when?: string
    photo?: Photo
    panel: Panel
    action: ReactNode
  }) => {
    const { id, of, name, label, facts, when, photo, panel, action } = props
    const isSaved = saved && !saved.removed && rowOf(saved.id, everything) === id
    const known = facts.filter(Boolean).join('\u00a0· ')
    return (
      <li key={id} className={`scroll-mt-4 scroll-mb-24 py-2.5 ${isSaved ? 'just-saved' : ''}`}>
        <div className="relative flex items-center gap-3">
          <Plate of={of} id={id} photo={photo} />
          <div className="min-w-0 flex-1 wrap-anywhere">
            <h3 className="text-lg leading-[1.2]">
              <button
                type="button"
                id={id}
                aria-label={label}
                className={wholeRow}
                onClick={(event) => open(event, panel)}
              >
                {name}
              </button>
            </h3>
            {known && <p className="text-[0.9375rem] text-muted">{known}</p>}
            {when && <p className="text-[0.9375rem] text-muted">{when}</p>}
          </div>
          {action}
        </div>
        {trouble?.id === id && (
          <p role="alert" className="font-semibold text-warning">
            {trouble.message}
          </p>
        )}
      </li>
    )
  }

  const itemRow = ({ item, found }: { item: Item; found: Plant[] }) => {
    const { id, of, name, short } = item
    const { lastWatering, next } = 'pot' in of ? of.pot : of.plant
    const inside = 'pot' in of ? plantsIn(id, plants) : []
    const only = onlyPlant(of, plants)
    // A plant just out of a pot shows that pot's watering, which isn't its own to undo.
    const own = 'pot' in of || !lastWatering?.container
    const watered = own && lastWatering && agoWords(lastWatering.on) === 'today' && lastWatering
    // A search says which plant it found, even when the pot holds many.
    const listed = 'pot' in of && (of.pot.name || found.length < inside.length) && listPlants(found)
    return row({
      id,
      of: 'pot' in of ? 'pot' : 'plant',
      name: short.name,
      label: only ? (names.plants.get(only.id) ?? name) : name,
      facts: [
        listed || (only && whyFound(only, short.name)),
        short.extra,
        problemFacts('pot' in of ? inside : [of.plant]),
      ],
      when: watered ? recentWords(watered, me) : nextWords(next, lastWatering),
      photo: latestPhoto('pot' in of ? inside : [of.plant]),
      panel: only ? { show: 'plant', plant: only } : { show: 'pot', pot: (of as { pot: Container }).pot },
      action: (
        <button
          type="button"
          aria-label={watered ? `Watered today: ${name}` : `Water ${name}`}
          className="group relative grid size-11 shrink-0 place-items-center rounded-full"
          onClick={(event) => {
            if (watered) open(event, { show: 'watered', of, entry: watered })
            else onWater(of)
          }}
        >
          <span
            className={`grid size-[34px] place-items-center rounded-full ${
              watered
                ? 'bg-action text-action-ink'
                : 'bg-tag-water text-tag-water-ink group-hover:outline-2 group-hover:outline-tag-water-ink'
            }`}
          >
            <Icon of={watered ? 'tick' : 'water'} className="size-5" />
          </span>
        </button>
      ),
    })
  }

  const plantNames = new Set(names.plants.values())
  const vacantRow = (pot: Container) => {
    const name = names.pots.get(pot.id) ?? 'Pot'
    // A pot and a plant can share a name, and their buttons mustn't.
    const label = plantNames.has(name) ? `${name} (pot)` : name
    return row({
      id: pot.id,
      of: 'pot',
      name,
      label: `${label}, empty`,
      facts: potFacts(pot, plants),
      panel: { show: 'pot', pot },
      action: (
        <button
          type="button"
          aria-label={`Add a plant to ${label}`}
          className="group relative grid size-11 shrink-0 place-items-center rounded-full"
          onClick={(event) => open(event, { show: 'add-plant', potId: pot.id })}
        >
          <span className="grid size-[34px] place-items-center rounded-full border-2 border-muted text-muted group-hover:bg-soft">
            <Icon of="add" className="size-5" />
          </span>
        </button>
      ),
    })
  }

  const section = (id: string, name: string, rows: ReactNode[], action?: ReactNode) =>
    rows.length > 0 && (
      <section key={id} aria-labelledby={`room-${id}`} className="grid gap-1">
        <div className="flex min-h-11 items-center gap-3">
          <h2
            id={`room-${id}`}
            className="min-w-0 flex-1 text-[1.375rem] leading-[1.15] wrap-anywhere"
          >
            {name}
          </h2>
          {action}
        </div>
        <ul className={`${card} divide-y divide-line py-0`}>{rows}</ul>
      </section>
    )

  const chip = (name: string, narrow: Omit<Find, 'text'>) => {
    const current = room?.id === narrow.room && whose === (narrow.whose ?? 'ALL')
    return (
      <Chip key={name} pressed={current} onClick={() => onFind({ text: find.text, ...narrow })}>
        {name}
      </Chip>
    )
  }
  const chooseMine = (none: boolean) => (
    <ChooseMine none={none} onChoose={(event) => open(event, { show: 'my-plants' })} />
  )
  const noneMine = whose === 'MINE' && !plants.some((plant) => isTheirs([plant]))

  return (
    <>
      {items.length + vacant.length >= searchFrom && (
        <div className="-mt-2 grid min-w-0 gap-3">
          <div className="relative">
            <Icon
              of="search"
              className="pointer-events-none absolute top-3 left-3 size-5 text-muted"
            />
            <input
              type="search"
              aria-label="Find a plant, pot or room"
              placeholder="Find a plant, pot or room"
              autoComplete="off"
              className="min-h-11 w-full rounded-control border border-muted bg-card pr-3 pl-10 text-base placeholder:text-muted placeholder:opacity-100"
              value={find.text}
              onChange={(event) => onFind({ ...find, text: event.target.value })}
            />
          </div>
          {(sharing || rooms.length > 1) && (
            <Chips label={sharing ? "Show whose, or one room" : 'Show one room'}>
              {chip(whoseWords.ALL, {})}
              {sharing && chip(whoseWords.MINE, { whose: 'MINE' })}
              {sharing && chip(whoseWords.SHARED, { whose: 'SHARED' })}
              {rooms.length > 1 && rooms.map(({ id, name }) => chip(name, { room: id }))}
            </Chips>
          )}
          {/* Always here, so a screen reader hears it change. */}
          <p aria-live="polite" className="text-muted empty:hidden">
            {wanted.length > 0 && count > 0 && `${count} found`}
            {count === 0 && !noneMine && `Nothing matches${room ? ` in ${room.name}` : ''}.`}
          </p>
          {count === 0 && !noneMine && (
            <Button
              className="justify-self-start"
              onClick={() => {
                onFind({ text: '' })
                document.getElementById('title')?.focus({ preventScroll: true })
              }}
            >
              Show everything
            </Button>
          )}
        </div>
      )}

      {rooms.map(({ id, name }) => {
        const rows = shown.filter(({ item }) => (item.room?.id ?? noRoom.id) === id)
        return section(
          id,
          name,
          rows.map(itemRow),
          wanted.length === 0 && whose === 'ALL' && rows.length > 1 && (
            <Button
              look="quiet"
              aria-label={`Log room: ${name}`}
              onClick={(event) => open(event, { show: 'log-room', room: { roomId: id } })}
            >
              Log room
            </Button>
          ),
        )
      })}
      {section('empty', 'Empty pots', shownVacant.map(vacantRow))}
      {whose === 'MINE' && chooseMine(noneMine)}
      {wanted.length === 0 && whose === 'ALL' && !room && (
        <div className="flex flex-wrap gap-x-5 empty:hidden">
          {plants.length > 0 && (
            <Button look="quiet" onClick={(event) => open(event, { show: 'safety', who: 'pets' })}>
              Which plants are harmful
            </Button>
          )}
          {everything.past.length > 0 && (
            <Button look="quiet" onClick={(event) => open(event, { show: 'past-plants' })}>
              Past plants ({everything.past.length})
            </Button>
          )}
        </div>
      )}
    </>
  )
}
