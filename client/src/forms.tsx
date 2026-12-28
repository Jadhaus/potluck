import { nextPot, type Container, type Destination, type Location, type Placement, type Plant } from '@potluck/shared'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { api, ApiError, type Everything } from './api'
import { GrowLightFields, missingFacts, readLight, WindowFields } from './fit'
import { GuidePicker, NameFields, readGuide } from './guide'
import { MixField, mixValue, readMix } from './mixes'
import { OwnerField, readOwner } from './owners'
import { PoleFields, readPole } from './pole'
import { emptyPots } from './supplies'
import { Button, Checkbox, Form, MoreDetails, SelectField, TextField } from './ui'
import {
  describeContainer,
  fromMm,
  gapWords,
  locationWords,
  nameAll,
  materialWords,
  pastPlace,
  plantName,
  plantsIn,
  potFacts,
  savedUnit,
  saveUnit,
  toMm,
  today,
  towards,
  typeWords,
  unitWords,
  type Unit,
} from './words'

/** What to say after saving, and the pot or plant to show. */
export interface Saved {
  /** After removing something, what's next to it. Nothing if it was the last. */
  id: string | undefined
  message: string
  removed?: boolean
}

/** After giving a plant a guide, there may still be things to ask before it has a date. */
type OnGuided = (saved: Saved) => Promise<void>

export interface FormProps {
  everything: Everything
  /** Called after saving, to reload and close. */
  onDone: (saved: Saved) => Promise<void>
  onCancel: () => void
}

const newLocation = 'new'
export const read = (data: FormData, name: string) => String(data.get(name) ?? '').trim() || null

/** Picks a location, or adds one on the way. */
function useLocationPicker(saved: Location[], start?: Location | null) {
  const [value, setValue] = useState(start?.id ?? '')
  const [added, setAdded] = useState<Location[]>([])

  const fields = (
    <>
      <SelectField
        label="Location"
        name="locationId"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      >
        <option value="">Not set</option>
        {[...saved, ...added].map((location) => (
          <option key={location.id} value={location.id}>
            {locationWords(location)}
          </option>
        ))}
        <option value={newLocation}>Add a new location…</option>
      </SelectField>
      {value === newLocation && (
        <>
          <TextField label="New location's name" name="locationName" required maxLength={100} />
          <Checkbox label="It's outdoors" name="outdoors" />
        </>
      )}
    </>
  )

  async function resolve(data: FormData): Promise<string | null> {
    if (value !== newLocation) return value || null
    const location = await api
      .addLocation({
        name: read(data, 'locationName') ?? '',
        environment: data.has('outdoors') ? 'OUTDOOR' : 'INDOOR',
      })
      .catch((err: unknown) => {
        // Its "name" is this form's "locationName". A pot has a name of its own.
        if (err instanceof ApiError && err.field === 'name') {
          throw new ApiError(err.message, 'locationName')
        }
        throw err
      })
    // If the rest of the form fails, trying again uses the one just added.
    setAdded((before) => [...before, location])
    setValue(location.id)
    return location.id
  }

  const outdoors = [...saved, ...added].some(
    ({ id, environment }) => id === value && environment === 'OUTDOOR',
  )
  return { fields, resolve, value, outdoors }
}

function options(words: Record<string, string>) {
  return Object.entries(words).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ))
}

/** A pot's width, in the unit this device used last. */
export function useWidth(mm: number | null) {
  const [unit, setUnit] = useState(savedUnit)
  const shown = (unit: Unit) => (mm ? String(fromMm(mm, unit)) : '')
  const [value, setValue] = useState(shown(unit))

  function change(next: Unit) {
    // Converts a saved size. A typed one stays: picking the unit says what was meant.
    if (value === shown(unit)) setValue(shown(next))
    setUnit(next)
  }

  const fields = (
    // Lined up at the bottom, because the longer label can wrap.
    <div className="flex items-end gap-3">
      <div className="min-w-0 flex-1">
        <TextField
          label="Width across the top"
          name="diameterMm"
          type="number"
          inputMode="decimal"
          min="0.5"
          max={unit === 'cm' ? 990 : 390}
          step="any"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </div>
      <div className="w-28">
        <SelectField
          label="Unit"
          name="unit"
          required
          value={unit}
          onChange={(e) => change(e.target.value as Unit)}
        >
          {options(unitWords)}
        </SelectField>
      </div>
    </div>
  )

  return {
    fields,
    unit,
    // Shown rounded, so an untouched size goes back exactly as it was.
    mm: () => (value === shown(unit) ? mm : value ? toMm(Number(value), unit) : null),
  }
}

/** Adds a pot, or edits one. */
export function PotForm(
  props: FormProps & {
    pot?: Container
    startIn?: Location | null
    /** Starts at the first fact that would make its dates closer. */
    closer?: boolean
  },
) {
  const { everything, pot, startIn, onDone, onCancel } = props
  const location = useLocationPicker(everything.locations, pot ? pot.location : startIn)
  const width = useWidth(pot?.diameterMm ?? null)
  const [mix, setMix] = useState(pot ? mixValue(pot) : '')
  const note = pot?.soil
  const light = pot && location.value === (pot.location?.id ?? '') ? pot.light : null
  const leftBehind = !light && Boolean(pot?.light)
  const facts = useRef<HTMLDivElement>(null)
  const missing = props.closer && pot ? missingFacts(pot) : []
  const start = missing.includes('light')
    ? 'window'
    : { width: 'diameterMm', material: 'material', soil: 'soilMix' }[missing[0] ?? '']
  useEffect(() => {
    if (start) facts.current?.querySelector<HTMLElement>(`[name=${start}]`)?.focus()
  }, [start])
  const drainage = { true: 'yes', false: 'no', null: '' }[String(pot?.hasDrainage ?? null)]

  async function save(data: FormData) {
    const holes = read(data, 'drainage')
    const input = {
      type: read(data, 'type') as Container['type'],
      name: read(data, 'name'),
      material: read(data, 'material') as Container['material'],
      diameterMm: width.mm(),
      hasDrainage: holes === null ? null : holes === 'yes',
      ...readMix(mix),
      soil: read(data, 'soil'),
      pole: readPole(data, pot?.pole ?? null, width.unit),
      locationId: await location.resolve(data),
      light: readLight(data),
    }
    const saved = await (pot ? api.editContainer(pot.id, input) : api.addContainer(input))
    saveUnit(width.unit)
    await onDone({
      id: saved.id,
      message: `${saved.name ?? describeContainer(saved)} ${pot ? 'updated' : 'added'}.`,
    })
  }

  return (
    <Form
      title={pot ? `Edit ${nameAll(everything).pots.get(pot.id) ?? 'pot'}` : 'Add a pot'}
      submit={pot ? 'Save changes' : 'Add pot'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <SelectField label="Type" name="type" required defaultValue={pot?.type}>
        {options(typeWords)}
      </SelectField>
      {location.fields}
      <div ref={facts} className="contents">
        {/* A window says nothing about a spot outdoors, and has no dates to change there. */}
        {!location.outdoors && (
          <WindowFields
            key={location.value}
            light={light}
            season={everything.season}
            leftBehind={leftBehind}
          />
        )}
        {width.fields}
        <SelectField label="Material" name="material" defaultValue={pot?.material ?? ''}>
          <option value="">Not sure</option>
          {options(materialWords)}
        </SelectField>
        <MixField
          recipes={everything.recipes}
          hint={
            note && !mix
              ? `The soil note says “${note.length > 80 ? `${note.slice(0, 79).trimEnd()}…` : note}”. Pick the closest mix so watering dates can use it.`
              : 'Some mixes dry out faster, so this can move watering dates.'
          }
          value={mix}
          onChange={setMix}
        />
      </div>
      <MoreDetails open={pot !== undefined}>
        <TextField label="Name" name="name" maxLength={100} defaultValue={pot?.name ?? ''} />
        <SelectField label="Drainage holes" name="drainage" defaultValue={drainage}>
          <option value="">Not sure</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </SelectField>
        <TextField
          label="Soil notes"
          name="soil"
          hint="Only a note. It doesn't change watering dates."
          maxLength={500}
          defaultValue={pot?.soil ?? ''}
        />
        {!location.outdoors && <GrowLightFields key={location.value} light={light} />}
        <PoleFields pole={pot?.pole ?? null} unit={width.unit} />
      </MoreDetails>
    </Form>
  )
}

/** Picks a pot, water or the ground, or something else that's offered. */
export function useDestinationPicker(
  everything: Everything,
  options: {
    without?: string
    start?: Placement
    potId?: string
    /** Other answers, for the form to handle. The first starts chosen. */
    offer?: { value: string; label: string }[]
    withoutWater?: boolean
    /** Where a place with no pot, or a new pot, starts out. */
    startIn?: Location | null
    /** The offered answer that needs no location. */
    noPlaceFor?: string
  } = {},
) {
  const { without, start, potId = '', offer = [], withoutWater, startIn, noPlaceFor } = options
  const { containers, plants, locations } = everything
  const names = nameAll(everything).pots
  const choices = containers.filter((container) => container.id !== without)
  const [picked, setPicked] = useState(start ? (start.container?.id ?? start.kind) : potId)
  const location = useLocationPicker(locations, start?.container ? null : (start?.location ?? startIn))
  const potless = picked === 'WATER' || picked === 'GROUND'
  // What's offered can change with the rest of the form.
  const chosen = potless || choices.some(({ id }) => id === picked) || offer.some((one) => one.value === picked)
  const value = chosen ? picked : (offer[0]?.value ?? '')
  const offered = offer.find((one) => one.value === value)?.value

  const fields = (
    <>
      <SelectField
        label="Where"
        name="to"
        required
        value={value}
        onChange={(e) => setPicked(e.target.value)}
      >
        {offer.length === 0 && (
          <option value="" disabled>
            Choose…
          </option>
        )}
        {offer.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
        {choices.length > 0 && (
          <optgroup label="Pots">
            {choices.map((container) => (
              <option key={container.id} value={container.id}>
                {[
                  // What sets it apart comes first: a phone cuts off the end.
                  names.get(container.id),
                  container.name &&
                    plantsIn(container.id, plants).length > 0 &&
                    `with ${plantsIn(container.id, plants).map(plantName).join(', ')}`,
                  ...potFacts(container, plants).reverse(),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="No pot">
          {!withoutWater && <option value="WATER">In water</option>}
          <option value="GROUND">In the ground</option>
        </optgroup>
      </SelectField>
      {(potless || (offered && offered !== noPlaceFor)) && location.fields}
    </>
  )

  const resolve = async (data: FormData): Promise<Destination> =>
    potless
      ? { kind: picked, locationId: await location.resolve(data) }
      : { kind: 'CONTAINER', containerId: value }

  return { fields, resolve, offered, value, pick: setPicked, locationId: location.resolve }
}

export const DayField = (props: {
  label: string
  start?: string
  min?: string
  max?: string | null
  onChange?: ComponentProps<'input'>['onChange']
}) => (
  <TextField
    label={props.label}
    name="on"
    type="date"
    required
    defaultValue={props.start ?? today()}
    min={props.min}
    max={props.max ?? today()}
    onChange={props.onChange}
  />
)

const arrived = (plant: Plant, how: 'added' | 'moved', before: Everything) =>
  `${[plantName(plant), how, plant.placement && towards(plant.placement, before)].filter(Boolean).join(' ')}.`

export function AddPlant({ potId, everything, onDone, onCancel }: FormProps & { potId?: string }) {
  const destination = useDestinationPicker(everything, { potId })

  async function save(data: FormData) {
    const plant = await api.addPlant({
      nickname: read(data, 'nickname'),
      species: read(data, 'species'),
      guide: readGuide(data),
      ...readOwner(data),
      to: await destination.resolve(data),
      on: read(data, 'on') ?? '',
    })
    await onDone({ id: plant.id, message: arrived(plant, 'added', everything) })
  }

  return (
    <Form title="Add a plant" submit="Add plant" onSubmit={save} onCancel={onCancel}>
      <NameFields />
      {destination.fields}
      <DayField label="There since" />
      <OwnerField />
    </Form>
  )
}

export function MovePlant({ plant, everything, onDone, onCancel }: FormProps & { plant: Plant }) {
  const destination = useDestinationPicker(everything, {
    without: plant.placement?.container?.id,
  })
  const now = everything.containers.find(({ id }) => id === plant.placement?.container?.id)
  // Its own width says nothing about the size a plant from a shared pot needs.
  const alone = now && plantsIn(now.id, everything.plants).length === 1
  const fits = alone ? nextPot(now, emptyPots(everything)) : undefined

  async function save(data: FormData) {
    const moved = await api.movePlant(plant.id, {
      to: await destination.resolve(data),
      on: read(data, 'on') ?? '',
    })
    await onDone({ id: moved.id, message: arrived(moved, 'moved', everything) })
  }

  return (
    <Form
      title={`Move ${nameAll(everything).plants.get(plant.id) ?? plantName(plant)}`}
      submit="Move plant"
      onSubmit={save}
      onCancel={onCancel}
    >
      {destination.fields}
      {fits && destination.value !== fits.id && (
        <div className="grid justify-items-start gap-2 rounded-control bg-soft p-3">
          <p className="wrap-anywhere">
            <span className="font-semibold">{nameAll(everything).pots.get(fits.id)}</span> is empty and about{' '}
            {gapWords(fits.diameterMm! - now!.diameterMm!)} wider, a good next size.
          </p>
          <Button
            onClick={(e) => {
              // This goes away, so the focus moves to what it changed.
              e.currentTarget.closest('form')?.querySelector<HTMLElement>('[name="to"]')?.focus()
              destination.pick(fits.id)
            }}
          >
            Use this pot
          </Button>
        </div>
      )}
      <DayField label="Moved on" />
    </Form>
  )
}

/** The other way round: starts from the pot, such as an empty one that was just scanned. */
export function MoveHere({ pot, everything, onDone, onCancel }: FormProps & { pot: Container }) {
  const names = nameAll(everything)
  const others = everything.plants
    .filter(({ placement }) => placement?.container?.id !== pot.id)
    .map(({ id }) => ({ id, name: names.plants.get(id) ?? '' }))
    .sort((a, b) => a.name.localeCompare(b.name))

  async function save(data: FormData) {
    const moved = await api.movePlant(read(data, 'plantId') ?? '', {
      to: { kind: 'CONTAINER', containerId: pot.id },
      on: read(data, 'on') ?? '',
    })
    await onDone({ id: moved.id, message: arrived(moved, 'moved', everything) })
  }

  return (
    <Form title="Move a plant here" submit="Move plant" onSubmit={save} onCancel={onCancel}>
      <p className="-mt-3 text-muted wrap-anywhere">{names.pots.get(pot.id)}</p>
      <SelectField label="Plant" name="plantId" required defaultValue="">
        <option value="" disabled>
          Choose a plant
        </option>
        {others.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectField>
      <DayField label="Moved on" />
    </Form>
  )
}

export function EditPlant(props: FormProps & { plant: Plant; onGuided: OnGuided }) {
  const { plant, everything, onDone, onCancel, onGuided } = props

  async function save(data: FormData) {
    const guide = readGuide(data)
    const saved = await api.editPlant(plant.id, {
      nickname: read(data, 'nickname'),
      species: read(data, 'species'),
      ...(guide !== plant.guide && { guide }),
      ...readOwner(data, plant),
    })
    const result = { id: saved.id, message: `${plantName(saved)} updated.` }
    await (guide && guide !== plant.guide ? onGuided(result) : onDone(result))
  }

  return (
    <Form
      title={`Edit ${nameAll(everything).plants.get(plant.id) ?? plantName(plant)}`}
      submit="Save changes"
      onSubmit={save}
      onCancel={onCancel}
    >
      <NameFields plant={plant} />
      <OwnerField plant={plant} />
    </Form>
  )
}

/** Gives a plant the numbers it's missing. */
export function UseGuide(props: FormProps & { plant: Plant; onGuided: OnGuided }) {
  const { plant, everything, onCancel, onGuided } = props
  const name = nameAll(everything).plants.get(plant.id) ?? plantName(plant)

  async function save(data: FormData) {
    await api.editPlant(plant.id, { guide: readGuide(data) })
    await onGuided({ id: plant.id, message: `${name} now follows the care guide.` })
  }

  return (
    <Form title={`Care guide for ${name}`} submit="Use this guide" onSubmit={save} onCancel={onCancel}>
      <GuidePicker plant={plant} />
    </Form>
  )
}

/** Without this there's nothing to count from, so a new plant would have no date. */
export function LastWatered(props: FormProps & { plant: Plant; saved: Saved }) {
  const { plant, everything, onDone, onCancel, saved } = props
  const potId = plant.placement?.container?.id
  async function save(data: FormData) {
    await api.logCare({
      to: [potId ? { kind: 'CONTAINER', containerId: potId } : { kind: 'PLANT', plantId: plant.id }],
      kinds: ['WATER'],
      on: read(data, 'on') ?? '',
    })
    await onDone(saved)
  }

  return (
    <Form
      title="When was it last watered?"
      submit="Save day"
      cancel="Skip"
      onSubmit={save}
      onCancel={onCancel}
    >
      <p className="wrap-anywhere">{saved.message}</p>
      <p className="text-muted">
        Potluck counts from this day. A rough one is fine.
        {potId && plantsIn(potId, everything.plants).length > 1 && ' It counts for the whole pot.'}
      </p>
      {/* Empty, because saving today by habit would record a watering that never happened. */}
      <DayField label="Last watered" start="" />
    </Form>
  )
}

/** One stay in a plant's history. The history is newest first. */
export interface StayOf {
  plant: Plant
  history: Placement[]
  stay: Placement
}

/** Corrects where a plant was, or the day it got there. */
export function CorrectStay(props: FormProps & StayOf & { onRemove: () => void }) {
  const { plant, history, stay, everything, onDone, onCancel, onRemove } = props
  const destination = useDestinationPicker(everything, { start: stay })
  const before = history[history.indexOf(stay) + 1]

  async function save(data: FormData) {
    await api.correctStay(plant.id, stay.id, {
      to: await destination.resolve(data),
      on: read(data, 'on') ?? '',
    })
    await onDone({ id: plant.id, message: `${plantName(plant)}'s history corrected.` })
  }

  return (
    <Form
      title={`Correct ${plantName(plant)}'s history`}
      submit="Save changes"
      onSubmit={save}
      onCancel={onCancel}
    >
      {destination.fields}
      <DayField
        label={before ? 'Moved on' : 'There since'}
        start={stay.startedOn}
        min={before?.startedOn}
        max={stay.endedOn}
      />
      {before && (
        <p className="text-muted">
          The stay before it ends the same day: {pastPlace(before, plant.id, everything).name}.
        </p>
      )}
      {history.length > 1 && (
        <Button look="quiet" className="justify-self-start" onClick={onRemove}>
          {before ? 'This move never happened' : 'It was never here'}
        </Button>
      )}
    </Form>
  )
}
