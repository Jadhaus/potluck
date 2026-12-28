import {
  mediumGuide,
  propagationMedia,
  propagationMethods,
  readyRoots,
  stageOf,
  type CuttingsInput,
  type Plant,
  type PlantSummary,
  type Propagation,
  type PropagationMedium,
  type PropagationMethod,
} from '@potluck/shared'
import { useRef, useState } from 'react'
import { api, ApiError, type Everything } from './api'
import { DayField, read, useDestinationPicker, type FormProps, type Saved } from './forms'
import { NameFields, readGuide } from './guide'
import { OwnerField, readOwner } from './owners'
import { Button, Checkbox, Form, MoreDetails, SelectField, TextField } from './ui'
import { dayWords, daysSince, every, lowerFirst, nameAll, nearDay, plantName, plantsIn, today } from './words'

export const methodWords = {
  STEM_CUTTING: 'Stem cutting',
  LEAF_CUTTING: 'Leaf cutting',
  DIVISION: 'Division',
  OFFSET: 'Offset or pup',
  AIR_LAYER: 'Air layer',
  OTHER: 'Another way',
} satisfies Record<PropagationMethod, string>

export const mediumWords = {
  WATER: 'Water',
  SOIL: 'Soil',
  MOSS: 'Moss',
  PERLITE: 'Perlite',
  LECA: 'LECA (clay balls)',
  OTHER: 'Something else',
} satisfies Record<PropagationMedium, string>

/** "In water", or nothing when it isn't one of these. */
const inWords = (medium: PropagationMedium) =>
  ({ WATER: 'in water', SOIL: 'in soil', MOSS: 'in moss', PERLITE: 'in perlite', LECA: 'in LECA', OTHER: '' })[medium]

const usualMedium: Record<PropagationMethod, PropagationMedium> = {
  STEM_CUTTING: 'WATER',
  LEAF_CUTTING: 'SOIL',
  DIVISION: 'SOIL',
  OFFSET: 'SOIL',
  AIR_LAYER: 'MOSS',
  OTHER: 'WATER',
}

/** Still growing roots. A gone one has no placement any more. */
export const isGrowing = (plant: Plant): plant is Plant & { propagation: Propagation } =>
  plant.propagation !== null && plant.propagation.pottedOn === null && plant.ended === null

/** "In water for 27 days", or "In water since today". */
export function growingWords({ medium, startedOn }: Propagation): string {
  const days = daysSince(startedOn)
  const time = days < 1 ? 'since today' : days === 1 ? 'for 1 day' : `for ${days} days`
  const place = inWords(medium)
  return place ? `${place.replace('i', 'I')} ${time}` : `Growing ${time}`
}

/** "Stem cutting of Goldie", or "Grown from Goldie and Neon". */
export function cameFrom({ method }: Propagation, parents: PlantSummary[]): string {
  const names = new Intl.ListFormat('en').format(parents.map(plantName))
  if (method === 'OTHER') return names ? `Grown from ${names}` : 'Growing roots'
  const how = method === 'OFFSET' ? 'Offset' : methodWords[method]
  return names ? `${how} of ${names}` : how
}

const options = (values: readonly string[], words: Record<string, string>) =>
  values.map((value) => (
    <option key={value} value={value}>
      {words[value]}
    </option>
  ))

const elsewhere = 'ELSEWHERE'

/** Which plant it was grown from. A plant that's gone can still have been. */
export function ParentField(props: {
  label: string
  name: string
  everything: Everything
  value: string
  onChange: (id: string) => void
  none: string
  /** Asks first, instead of starting on `none`. */
  ask?: boolean
  without?: (string | undefined)[]
}) {
  const { label, name, everything, value, onChange, none, ask = false, without = [] } = props
  const names = nameAll(everything).plants
  const list = (plants: Plant[], nameOf: (plant: Plant) => string) =>
    plants
      .filter(({ id }) => !without.includes(id))
      .map((plant) => ({ id: plant.id, name: nameOf(plant) }))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))
  const past = list(everything.past, (plant) => `${plantName(plant)} (${goneWords(plant)})`)
  return (
    <SelectField
      label={label}
      name={name}
      optional={false}
      required={ask}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {ask && (
        <option value="" disabled>
          Choose…
        </option>
      )}
      <option value={ask ? elsewhere : ''}>{none}</option>
      <optgroup label="Plants">{list(everything.plants, (plant) => names.get(plant.id) ?? plantName(plant))}</optgroup>
      {past.length > 0 && <optgroup label="Past plants">{past}</optgroup>}
    </SelectField>
  )
}

const endingWords = { DIED: 'died', GIVEN_AWAY: 'given away', SOLD: 'sold', LOST: 'lost' }
/** "died Jun 20". */
const goneWords = ({ ended }: Plant) => (ended ? `${endingWords[ended.how]} ${nearDay(ended.on)}` : 'gone')

/** Adds cuttings from a plant, or from somewhere else, and says what they grow in. */
export function StartCuttings(props: FormProps & { parentId?: string }) {
  const { everything, onDone, onCancel } = props
  const [parentId, setParentId] = useState(props.parentId ?? '')
  const [method, setMethod] = useState<PropagationMethod>('STEM_CUTTING')
  const [chosen, setMedium] = useState<PropagationMedium>()
  const [typed, setTyped] = useState('1')
  const medium = chosen ?? usualMedium[method]
  const count = Math.max(1, Math.floor(Number(typed)) || 1)
  const parent = [...everything.plants, ...everything.past].find(({ id }) => id === parentId)
  // An air layer roots while it's still on its parent.
  const attached = method === 'AIR_LAYER' ? parent?.placement : null

  const glass = medium === 'WATER'
  const together = { value: 'TOGETHER', label: glass ? 'All in one glass or jar' : 'All in one new pot' }
  const apart =
    count > 1
      ? { value: 'APART', label: glass ? 'A glass or jar each' : 'A new pot each' }
      : { value: 'APART', label: glass ? 'A glass or jar of its own' : 'A new pot' }
  const where = useDestinationPicker(everything, {
    offer: count > 1 ? [together, apart] : [apart],
    withoutWater: true,
    startIn: parent?.placement?.location,
  })

  async function save(data: FormData) {
    const to: CuttingsInput['to'] = attached
      ? attached.container
        ? { kind: 'CONTAINER', containerId: attached.container.id }
        : { kind: attached.kind === 'WATER' ? 'WATER' : 'GROUND', locationId: attached.location?.id ?? null }
      : where.offered
        ? { kind: 'NEW', together: where.offered === 'TOGETHER', locationId: await where.locationId(data) }
        : await where.resolve(data)
    const saved = await api.addCuttings({
      ...(parent
        ? { parentIds: [parent.id], ...readOwner(data, parent) }
        : { parentIds: [], species: read(data, 'species'), guide: readGuide(data), ...readOwner(data) }),
      nickname: read(data, 'nickname'),
      method,
      medium,
      on: read(data, 'on') ?? '',
      count,
      to,
    })
    const [first] = saved
    const name = first ? plantName(first) : 'Cutting'
    await onDone({ id: first?.id, message: saved.length > 1 ? `${name} and ${saved.length - 1} more added.` : `${name} added.` })
  }

  return (
    <Form
      title={props.parentId && parent ? `Start a cutting from ${plantName(parent)}` : 'Start a cutting'}
      submit={count > 1 ? `Add ${count} cuttings` : 'Add cutting'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <ParentField
        label="Grown from"
        name="parentId"
        everything={everything}
        value={parentId}
        onChange={setParentId}
        none="Not one of my plants"
        ask
      />
      {parentId === elsewhere && <NameFields />}
      <SelectField
        label="Kind"
        name="method"
        required
        value={method}
        onChange={(e) => setMethod(e.target.value as PropagationMethod)}
      >
        {options(propagationMethods, methodWords)}
      </SelectField>
      <SelectField
        label="Growing roots in"
        name="medium"
        required
        hint={mediumHint(medium)}
        value={medium}
        onChange={(e) => setMedium(e.target.value as PropagationMedium)}
      >
        {options(propagationMedia, mediumWords)}
      </SelectField>
      <TextField
        label="How many"
        name="count"
        type="number"
        inputMode="numeric"
        min="1"
        max="20"
        step="1"
        required
        hint={count > 1 ? 'Each gets its own entry, so each can root, or not, on its own.' : undefined}
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
      />
      {attached ? (
        <p className="text-muted">It stays with {parent && plantName(parent)} until you pot it up.</p>
      ) : (
        where.fields
      )}
      <DayField label="Started on" />
      {parent && (
        <MoreDetails open={false}>
          <TextField
            label="Nickname"
            name="nickname"
            maxLength={90}
            hint={`Left empty, it's named after ${plantName(parent)}.`}
          />
          <OwnerField key={parent.id} plant={parent} />
        </MoreDetails>
      )}
      {!parent && <OwnerField />}
    </Form>
  )
}

/** What choosing it does to the dates. */
function mediumHint(medium: PropagationMedium): string {
  const days = mediumGuide[medium]?.days
  if (!days) return 'Potluck has no days for this, so set how often yourself.'
  return medium === 'WATER'
    ? `Potluck will suggest fresh water ${every(days)}.`
    : `Potluck will suggest a look ${every(days)}, to keep it damp.`
}

const DateField = (props: { label: string; name: string; start: string | null; required?: boolean; hint?: string }) => (
  <TextField
    label={props.label}
    name={props.name}
    type="date"
    required={props.required}
    hint={props.hint}
    max={today()}
    defaultValue={props.start ?? ''}
  />
)

/** Corrects how a plant was grown, or starts following one that's already here. */
export function EditCutting(props: FormProps & { plant: Plant; onStop: () => void }) {
  const { plant, everything, onDone, onCancel, onStop } = props
  const { propagation, placement } = plant
  const [first, setFirst] = useState(plant.parents[0]?.id ?? '')
  const [second, setSecond] = useState(plant.parents[1]?.id ?? '')
  const inWater = placement?.kind === 'WATER'

  async function save(data: FormData) {
    const saved = await api.setPropagation(plant.id, {
      parentIds: [first, second].filter((id) => id !== ''),
      method: read(data, 'method') as PropagationMethod,
      medium: read(data, 'medium') as PropagationMedium,
      startedOn: read(data, 'startedOn') ?? undefined,
      rootedOn: read(data, 'rootedOn'),
      readyOn: read(data, 'readyOn'),
      ...(!inWater && { pottedOn: read(data, 'pottedOn') }),
    })
    const name = plantName(saved)
    await onDone({
      id: plant.id,
      message: propagation ? `${name} updated.` : isGrowing(saved) ? `${name} is now in Propagation.` : `How ${name} started is saved.`,
    })
  }

  return (
    <Form
      title={propagation ? `How ${plantName(plant)} started` : `Follow ${plantName(plant)} as a cutting`}
      submit={propagation ? 'Save changes' : 'Save cutting'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <ParentField
        label="Grown from"
        name="parentId"
        everything={everything}
        value={first}
        onChange={(id) => {
          setFirst(id)
          if (!id) setSecond('')
        }}
        none="Not known, or not one of mine"
        without={[plant.id, second]}
      />
      <SelectField label="Kind" name="method" required defaultValue={propagation?.method ?? 'STEM_CUTTING'}>
        {options(propagationMethods, methodWords)}
      </SelectField>
      <SelectField
        label={propagation?.pottedOn ? 'Grew roots in' : 'Growing roots in'}
        name="medium"
        required
        defaultValue={propagation?.medium ?? (inWater ? 'WATER' : 'SOIL')}
      >
        {options(propagationMedia, mediumWords)}
      </SelectField>
      <DateField
        label="Started on"
        name="startedOn"
        required
        hint={propagation ? undefined : 'A rough day is fine.'}
        start={propagation?.startedOn ?? plant.placement?.startedOn ?? null}
      />
      <DateField label="Roots showing on" name="rootedOn" start={propagation?.rootedOn ?? null} />
      <DateField label="Ready to pot up on" name="readyOn" start={propagation?.readyOn ?? null} />
      {!inWater && (
        <DateField
          label="Potted up on"
          name="pottedOn"
          hint="Leave it empty while it's still growing roots."
          start={propagation?.pottedOn ?? null}
        />
      )}
      {first && (
        <MoreDetails open={second !== ''}>
          <ParentField
            label="Second parent, for a cross"
            name="secondParentId"
            everything={everything}
            value={second}
            onChange={setSecond}
            none="None"
            without={[plant.id, first]}
          />
        </MoreDetails>
      )}
      {propagation && (
        <Button look="quiet" className="justify-self-start" onClick={onStop}>
          It isn't a cutting
        </Button>
      )}
    </Form>
  )
}

export function StopFollowing({ plant, onDone, onCancel }: FormProps & { plant: Plant }) {
  const name = plantName(plant)
  return (
    <Form
      title={`Stop following ${name} as a cutting?`}
      submit="Stop following"
      danger
      cancel="Keep it"
      onSubmit={async () => {
        await api.removePropagation(plant.id)
        await onDone({ id: plant.id, message: `${name} isn't followed as a cutting any more.` })
      }}
      onCancel={onCancel}
    >
      <p>
        This deletes how and when it was started, and when it rooted. The plant, its care and its
        photos stay. It can't be undone.
      </p>
    </Form>
  )
}

/** It becomes a plant like any other. Everything known about it stays. */
export function PotUp({ plant, everything, onDone, onCancel }: FormProps & { plant: Plant }) {
  const { placement, propagation } = plant
  const name = nameAll(everything).plants.get(plant.id) ?? plantName(plant)
  const its = placement?.container
  const alone = its && plantsIn(its.id, everything.plants).length === 1
  // Water and an air layer's parent are places it has to leave.
  const stays = placement?.kind === 'GROUND' || (its && propagation?.medium !== 'WATER' && propagation?.method !== 'AIR_LAYER')
  const fresh = { value: 'NEW', label: 'A new pot' }
  const stay = { value: 'STAY', label: its ? 'The pot it grew roots in' : "Where it's growing now" }
  const where = useDestinationPicker(everything, {
    offer: stays ? (alone ? [stay, fresh] : [fresh, stay]) : [fresh],
    withoutWater: true,
    without: its?.id,
    startIn: placement?.location,
    noPlaceFor: 'STAY',
  })
  // If only the last step fails, trying again uses the pot just added.
  const added = useRef<{ id: string; locationId: string | null }>(undefined)

  async function newPot(data: FormData) {
    const locationId = await where.locationId(data)
    if (!added.current) {
      added.current = { id: (await api.addContainer({ type: 'POT', locationId })).id, locationId }
    } else if (added.current.locationId !== locationId) {
      await api.editContainer(added.current.id, { locationId })
      added.current.locationId = locationId
    }
    return { kind: 'CONTAINER' as const, containerId: added.current.id }
  }

  async function save(data: FormData) {
    await api.potUp(plant.id, {
      to: where.offered === 'STAY' ? null : where.offered ? await newPot(data) : await where.resolve(data),
      on: read(data, 'on') ?? '',
      watered: data.has('watered'),
    })
    await onDone({ id: plant.id, message: `${plantName(plant)} potted up. It's in Plants with the others.` })
  }

  return (
    <Form title={`Pot up ${name}`} submit="Pot up" onSubmit={save} onCancel={onCancel}>
      {where.fields}
      {where.offered === 'NEW' && (
        <p className="text-muted">Next, Potluck suggests a soil mix. You can add the pot's size there too.</p>
      )}
      <DayField label="Potted up on" />
      <Checkbox label="I watered it in" name="watered" defaultChecked />
      <p className="text-muted">
        From now on it gets the usual care for its kind. Its photos and history stay with it.
      </p>
    </Form>
  )
}

/** Where a cutting is up to, and the likeliest next steps. Each step is one tap, for today. */
export function CuttingBlock(props: {
  plant: Plant & { propagation: Propagation }
  /** Reloads and stays here. */
  onStage: (saved: Saved) => Promise<void>
  onPotUp: () => void
  onEdit: () => void
  onEnd: () => void
}) {
  const { plant, onStage, onPotUp, onEdit, onEnd } = props
  const { propagation } = plant
  const stage = stageOf(propagation)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const title = useRef<HTMLHeadingElement>(null)

  async function reach(day: 'rootedOn' | 'readyOn') {
    setBusy(true)
    setProblem(undefined)
    try {
      await api.setPropagation(plant.id, { [day]: today() })
      await onStage({ id: plant.id, message: `${plantName(plant)} updated.` })
      // The button that was tapped may be gone, and this says what changed.
      title.current?.focus()
    } catch (err) {
      setProblem(`Not saved. ${err instanceof ApiError ? err.message : 'Something went wrong. Try again.'}`)
    } finally {
      setBusy(false)
    }
  }

  const since = (day: string | null) => (day && day !== today() ? ` since ${nearDay(day)}` : '')
  const now = {
    STARTED: 'No roots yet',
    ROOTED: `Roots showing${since(propagation.rootedOn)}`,
    READY: `Ready to pot up${since(propagation.readyOn)}`,
    POTTED: '',
  }[stage]

  return (
    <section aria-labelledby="cutting" className="grid gap-2">
      <h3 id="cutting" ref={title} tabIndex={-1} className="text-lg leading-[1.15] wrap-anywhere outline-none">
        {now}
      </h3>
      <p className="-mt-1 text-muted wrap-anywhere">
        {cameFrom(propagation, plant.parents)}, {lowerFirst(growingWords(propagation))}.
        {stage !== 'READY' && ` Pot it up once the roots are ${readyRoots.words}.`}
      </p>
      <div className="flex flex-wrap gap-3">
        {stage === 'STARTED' && (
          <Button disabled={busy} onClick={() => void reach('rootedOn')}>
            Roots are showing
          </Button>
        )}
        {stage === 'ROOTED' && (
          <Button disabled={busy} onClick={() => void reach('readyOn')}>
            Mark as ready
          </Button>
        )}
        <Button onClick={onPotUp}>Pot up</Button>
      </div>
      {problem && (
        <p role="alert" className="font-semibold text-warning">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-x-5">
        <Button look="quiet" onClick={onEdit}>
          Correct its days
        </Button>
        <Button look="quiet" onClick={onEnd}>
          It didn't make it
        </Button>
      </div>
    </section>
  )
}

/** Each day that's known, for a plant that was a cutting once. */
export function HowItStarted({ plant, onEdit }: { plant: Plant & { propagation: Propagation }; onEdit?: () => void }) {
  const { propagation, parents } = plant
  const { startedOn, rootedOn, readyOn, pottedOn, medium } = propagation
  const days = [
    { what: 'Started', day: startedOn },
    { what: 'Roots showing', day: rootedOn },
    { what: 'Ready to pot up', day: readyOn },
    { what: 'Potted up', day: pottedOn },
  ].flatMap(({ what, day }) => (day ? [{ what, day }] : []))
  return (
    <div className="grid gap-2">
      <p className="wrap-anywhere">
        {[cameFrom(propagation, parents), inWords(medium)].filter(Boolean).join(', ')}.
      </p>
      <dl className="grid gap-1">
        {days.map(({ what, day }) => (
          <div key={what} className="flex justify-between gap-3">
            <dt>{what}</dt>
            <dd className="text-muted">{dayWords(day)}</dd>
          </div>
        ))}
      </dl>
      {onEdit && (
        <Button look="quiet" className="justify-self-start" onClick={onEdit}>
          Correct
        </Button>
      )}
    </div>
  )
}
