import type { Container, Destination, Location, Plant } from '@potluck/shared'
import { useState } from 'react'
import { api, ApiError, type Everything } from './api'
import { Checkbox, Form, SelectField, TextField } from './ui'
import {
  describeContainer,
  inchesToMm,
  locationWords,
  nameAll,
  materialWords,
  plantName,
  plantsIn,
  potFacts,
  today,
  towards,
  typeWords,
} from './words'

/** What to say after saving, and the pot or plant to show. */
export interface Saved {
  id: string
  message: string
}

interface FormProps {
  everything: Everything
  /** Called after saving, to reload and close. */
  onDone: (saved: Saved) => Promise<void>
  onCancel: () => void
}

const newLocation = 'new'
const read = (data: FormData, name: string) => String(data.get(name) ?? '').trim() || null

/** Picks a location, or adds one on the way. */
function useLocationPicker(saved: Location[]) {
  const [value, setValue] = useState('')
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

  return { fields, resolve }
}

function options(words: Record<string, string>) {
  return Object.entries(words).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ))
}

export function AddContainer({ everything, onDone, onCancel }: FormProps) {
  const location = useLocationPicker(everything.locations)

  async function save(data: FormData) {
    const inches = Number(read(data, 'inches'))
    const drainage = read(data, 'drainage')
    const pot = await api.addContainer({
      type: read(data, 'type') as Container['type'],
      name: read(data, 'name'),
      material: read(data, 'material') as Container['material'],
      diameterMm: inches ? inchesToMm(inches) : null,
      hasDrainage: drainage === null ? null : drainage === 'yes',
      soil: read(data, 'soil'),
      hasMossPole: data.has('mossPole'),
      locationId: await location.resolve(data),
    })
    await onDone({ id: pot.id, message: `${pot.name ?? describeContainer(pot)} added.` })
  }

  return (
    <Form title="Add a pot" submit="Add pot" onSubmit={save} onCancel={onCancel}>
      <SelectField label="Type" name="type">
        {options(typeWords)}
      </SelectField>
      <TextField label="Name (optional)" name="name" maxLength={100} />
      <SelectField label="Material" name="material">
        <option value="">Not sure</option>
        {options(materialWords)}
      </SelectField>
      <TextField
        label="Width across the top, in inches"
        name="inches"
        type="number"
        inputMode="decimal"
        min="0.5"
        max="390"
        step="any"
      />
      <SelectField label="Drainage holes" name="drainage">
        <option value="">Not sure</option>
        <option value="yes">Yes</option>
        <option value="no">No</option>
      </SelectField>
      <TextField label="Soil" name="soil" maxLength={500} />
      <Checkbox label="Has a moss pole" name="mossPole" />
      {location.fields}
    </Form>
  )
}

/** Picks a pot, water or the ground. */
function useDestinationPicker(everything: Everything, currentId?: string) {
  const { containers, plants, locations } = everything
  const names = nameAll(everything).pots
  const choices = containers.filter((container) => container.id !== currentId)
  const [value, setValue] = useState('')
  const location = useLocationPicker(locations)
  const potless = value === 'WATER' || value === 'GROUND'

  const fields = (
    <>
      <SelectField
        label="Where"
        name="to"
        required
        value={value}
        onChange={(e) => setValue(e.target.value)}
      >
        <option value="" disabled>
          Choose…
        </option>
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
          <option value="WATER">In water</option>
          <option value="GROUND">In the ground</option>
        </optgroup>
      </SelectField>
      {potless && location.fields}
    </>
  )

  const resolve = async (data: FormData): Promise<Destination> =>
    potless
      ? { kind: value, locationId: await location.resolve(data) }
      : { kind: 'CONTAINER', containerId: value }

  return { fields, resolve }
}

const DayField = ({ label }: { label: string }) => (
  <TextField label={label} name="on" type="date" required defaultValue={today()} max={today()} />
)

const arrived = (plant: Plant, how: 'added' | 'moved', before: Everything) =>
  `${[plantName(plant), how, plant.placement && towards(plant.placement, before)].filter(Boolean).join(' ')}.`

export function AddPlant({ everything, onDone, onCancel }: FormProps) {
  const destination = useDestinationPicker(everything)

  async function save(data: FormData) {
    const plant = await api.addPlant({
      nickname: read(data, 'nickname'),
      species: read(data, 'species'),
      to: await destination.resolve(data),
      on: read(data, 'on') ?? '',
    })
    await onDone({ id: plant.id, message: arrived(plant, 'added', everything) })
  }

  return (
    <Form title="Add a plant" submit="Add plant" onSubmit={save} onCancel={onCancel}>
      <p>Fill in a nickname, a species or both.</p>
      <TextField label="Nickname" name="nickname" maxLength={100} />
      <TextField label="Species" name="species" maxLength={200} />
      {destination.fields}
      <DayField label="There since" />
    </Form>
  )
}

export function MovePlant({ plant, everything, onDone, onCancel }: FormProps & { plant: Plant }) {
  const destination = useDestinationPicker(everything, plant.placement?.container?.id)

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
      <DayField label="Moved on" />
    </Form>
  )
}
