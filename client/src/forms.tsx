import type { Container, Destination, Location, Plant } from '@potluck/shared'
import { useState } from 'react'
import { api, type Everything } from './api'
import { Checkbox, Form, SelectField, TextField } from './ui'
import {
  containerName,
  inchesToMm,
  locationWords,
  materialWords,
  plantName,
  today,
  typeWords,
} from './words'

interface FormProps {
  everything: Everything
  /** Called after saving, to reload and close. */
  onDone: () => Promise<void>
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
      <SelectField label="Location" value={value} onChange={(e) => setValue(e.target.value)}>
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
    const location = await api.addLocation({
      name: read(data, 'locationName') ?? '',
      environment: data.has('outdoors') ? 'OUTDOOR' : 'INDOOR',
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
    await api.addContainer({
      type: read(data, 'type') as Container['type'],
      name: read(data, 'name'),
      material: read(data, 'material') as Container['material'],
      diameterMm: inches ? inchesToMm(inches) : null,
      hasDrainage: drainage === null ? null : drainage === 'yes',
      soil: read(data, 'soil'),
      hasMossPole: data.has('mossPole'),
      locationId: await location.resolve(data),
    })
    await onDone()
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
function useDestinationPicker({ containers, locations }: Everything, currentId?: string) {
  const choices = containers.filter((container) => container.id !== currentId)
  const [value, setValue] = useState('')
  const location = useLocationPicker(locations)
  const potless = value === 'WATER' || value === 'GROUND'

  const fields = (
    <>
      <SelectField
        label="Where"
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
                  containerName(container),
                  container.plants.length > 0 && `with ${container.plants.map(plantName).join(', ')}`,
                  container.location && locationWords(container.location),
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

export function AddPlant({ everything, onDone, onCancel }: FormProps) {
  const destination = useDestinationPicker(everything)

  async function save(data: FormData) {
    await api.addPlant({
      nickname: read(data, 'nickname'),
      species: read(data, 'species'),
      to: await destination.resolve(data),
      on: read(data, 'on') ?? '',
    })
    await onDone()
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
    await api.movePlant(plant.id, {
      to: await destination.resolve(data),
      on: read(data, 'on') ?? '',
    })
    await onDone()
  }

  return (
    <Form
      title={`Move ${plantName(plant)}`}
      submit="Move plant"
      onSubmit={save}
      onCancel={onCancel}
    >
      {destination.fields}
      <DayField label="Moved on" />
    </Form>
  )
}
