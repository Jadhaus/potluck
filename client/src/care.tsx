import {
  plantCare,
  poleJobs,
  potCare,
  type CareEntry,
  type CareInput,
  type CareKind,
  type Container,
  type Plant,
} from '@potluck/shared'
import { useRef, useState } from 'react'
import { api, ApiError, type Everything } from './api'
import { DayField, read, type FormProps } from './forms'
import { useMe } from './owners'
import { Sheet } from './Sheet'
import { Button, Checkbox, Form, MoreDetails, SheetActions, TextField } from './ui'
import { alreadyWords, careName, careWords, dayWords, lowerFirst, nameAll, plantName, recentWords, today } from './words'

/** What was cared for: a whole pot, or one plant. */
export type Subject = { pot: Container } | { plant: Plant }

export const idOf = (of: Subject) => ('pot' in of ? of.pot.id : of.plant.id)
export const target = (of: Subject): CareInput['to'][number] =>
  'pot' in of
    ? { kind: 'CONTAINER', containerId: of.pot.id }
    : { kind: 'PLANT', plantId: of.plant.id }

export function nameOf(of: Subject, everything: Everything): string {
  const names = nameAll(everything)
  return 'pot' in of
    ? (names.pots.get(of.pot.id) ?? 'Pot')
    : (names.plants.get(of.plant.id) ?? plantName(of.plant))
}

/** A plant's form has its pot's care too. In water, there's no soil to care for. */
function kindsFor(of: Subject, itsPot: Container | undefined): CareKind[] {
  const pot = 'pot' in of ? of.pot : itsPot
  // A jar of cuttings has no soil.
  if (pot && pot.next?.fertilizer === null) return ['WATER', 'ROTATE', ...('pot' in of ? [] : plantCare), 'CUSTOM']
  if (pot) return [...potCare, ...(pot.pole ? poleJobs : []), ...('pot' in of ? [] : plantCare), 'CUSTOM']
  if ('pot' in of) return []
  if (of.plant.placement?.kind === 'GROUND') return [...potCare, ...plantCare, 'CUSTOM']
  return ['WATER', 'FERTILIZE', 'ROTATE', ...plantCare, 'CUSTOM']
}

const readAmount = (data: FormData) => {
  const amount = read(data, 'amountMl')
  return amount === null ? null : Number(amount)
}
const AmountField = ({ start }: { start?: number | null }) => (
  <TextField
    label="Water, in ml"
    name="amountMl"
    type="number"
    inputMode="numeric"
    min="1"
    max="100000"
    step="1"
    defaultValue={start ?? ''}
  />
)
const CustomField = ({ label, start }: { label: string; start?: string | null }) => (
  <TextField
    label={label}
    name="customName"
    required
    maxLength={100}
    defaultValue={start ?? ''}
  />
)
const NotesField = ({ start }: { start?: string | null }) => (
  <TextField label="Notes" name="notes" maxLength={1000} defaultValue={start ?? ''} />
)

export function LogCare(
  props: FormProps & {
    of: Subject
    /** Starts ticked, with the day left to fill in. */
    past?: CareKind
  },
) {
  const { of, everything, onDone, onCancel, past } = props
  const [kinds, setKinds] = useState<CareKind[]>(past ? [past] : [])
  const name = nameOf(of, everything)
  const me = useMe()
  const itsPot =
    'plant' in of
      ? everything.containers.find(({ id }) => id === of.plant.placement?.container?.id)
      : undefined
  const shared = itsPot && itsPot.plants.length > 1
  const seen = useRef<string[]>([])

  async function save(data: FormData) {
    if (kinds.length === 0) throw new ApiError('Tick at least one thing you did.')
    const customName = read(data, 'customName')
    const details = {
      kinds,
      on: read(data, 'on') ?? '',
      amountMl: readAmount(data),
      customName,
      notes: read(data, 'notes'),
      seen: seen.current,
    }
    await api
      .logCare(
        // The server puts each on the plant or its pot, and saves all of it or none.
        'plant' in of && itsPot
          ? { ...details, withPot: true, to: [{ kind: 'PLANT', plantId: of.plant.id }] }
          : { ...details, to: [target(of)] },
      )
      .catch((err: unknown) => {
        if (!(err instanceof ApiError && err.already)) throw err
        // Now they've seen it, so saving again is meant.
        seen.current.push(...err.already.map(({ entry }) => entry.id))
        const done = err.already.map(({ entry }) => alreadyWords(entry, me)).join(' ')
        throw new ApiError(`${done} Save again to log it anyway.`)
      })
    const done = kinds.map((kind) => 
      lowerFirst(kind === 'CUSTOM' && customName ? customName : careWords[kind]),
    )
    await onDone({ id: idOf(of), message: `${name}: ${done.join(', ')}.` })
  }

  return (
    <Form title={`Log care for ${name}`} submit="Save care" onSubmit={save} onCancel={onCancel}>
      <fieldset>
        <legend className="mb-1 font-semibold">What did you do?</legend>
        <div className="grid grid-cols-2 gap-x-3">
          {kindsFor(of, itsPot).map((kind) => (
            <Checkbox
              key={kind}
              label={careWords[kind]}
              name="kinds"
              value={kind}
              checked={kinds.includes(kind)}
              onChange={(e) =>
                setKinds(e.target.checked ? [...kinds, kind] : kinds.filter((k) => k !== kind))
              }
            />
          ))}
        </div>
      </fieldset>
      {kinds.includes('CUSTOM') && <CustomField label="What else did you do?" />}
      {kinds.includes('FRESH_SOIL') && ('pot' in of || itsPot) && (
        <p>This doesn't change which soil the pot has. New soil, in its details, does both and suggests a mix.</p>
      )}
      {('pot' in of || itsPot) && (
        <p className="text-muted">
          {'pot' in of
            ? 'This counts for every plant in the pot. '
            : shared && 'Care for the pot, such as water and fertilizer, counts for every plant in it. '}
          Repotted into a different one? Use Move in the plant's details.
        </p>
      )}
      {/* Empty, because saving today by habit would record care that never happened. */}
      <DayField label={past ? 'Day it was last done' : 'Day'} {...(past && { start: '' })} />
      <MoreDetails open={false}>
        {kinds.includes('WATER') && <AmountField />}
        <NotesField />
      </MoreDetails>
    </Form>
  )
}

type EntryProps = FormProps & { of: Subject; entry: CareEntry }

/** Says who else a change to pot care touches, since it can be opened from one plant. */
const Shared = ({ entry }: { entry: CareEntry }) =>
  entry.container && (
    <p className="text-muted">This counts for every plant that was in the pot that day.</p>
  )

export function CorrectCare(props: EntryProps & { onRemove: () => void }) {
  const { of, entry, everything, onDone, onCancel, onRemove } = props

  async function save(data: FormData) {
    await api.correctCare(entry.id, {
      on: read(data, 'on') ?? '',
      notes: read(data, 'notes'),
      ...(entry.kind === 'WATER' && { amountMl: readAmount(data) }),
      ...(entry.kind === 'CUSTOM' && { customName: read(data, 'customName') }),
    })
    await onDone({ id: idOf(of), message: `Care corrected for ${nameOf(of, everything)}.` })
  }

  return (
    <Form
      title={`Correct: ${careName(entry)}`}
      submit="Save changes"
      onSubmit={save}
      onCancel={onCancel}
    >
      <Shared entry={entry} />
      {entry.kind === 'CUSTOM' && <CustomField label="What did you do?" start={entry.customName} />}
      <DayField label="Day" start={entry.on} />
      {entry.kind === 'WATER' && <AmountField start={entry.amountMl} />}
      <NotesField start={entry.notes} />
      <Button look="quiet" className="justify-self-start" onClick={onRemove}>
        Remove this entry
      </Button>
    </Form>
  )
}

export function RemoveCare({ of, entry, everything, onDone, onCancel }: EntryProps) {
  async function remove() {
    await api.removeCare(entry.id)
    await onDone({ id: idOf(of), message: `Care corrected for ${nameOf(of, everything)}.` })
  }

  return (
    <Form
      title="Remove this care entry?"
      submit="Remove entry"
      danger
      cancel="Keep it"
      onSubmit={remove}
      onCancel={onCancel}
    >
      <p>
        <strong className="block">{careName(entry)}</strong>
        {dayWords(entry.on)}
      </p>
      <Shared entry={entry} />
      <p>It can't be undone.</p>
    </Form>
  )
}

/** Opened by tapping "Watered today". */
export function WateredToday(props: EntryProps & { onAgain: () => void }) {
  const { of, entry, everything, onDone, onCancel, onAgain } = props
  const name = nameOf(of, everything)
  const me = useMe()

  async function undo() {
    await api.removeCare(entry.id)
    await onDone({ id: idOf(of), message: `Watering undone for ${name}.` })
  }

  return (
    <Form
      title={`${name} was watered today`}
      submit="Undo watering"
      danger
      cancel="Close"
      onSubmit={undo}
      onCancel={onCancel}
    >
      <p className="-mt-3 text-muted wrap-anywhere">{recentWords(entry, me)}</p>
      {entry.kind === 'FLUSH' && (
        <p>It was logged as flushing the soil, which counts as watering. Undoing removes that entry.</p>
      )}
      <p>Tapped it by mistake? Undo it. If you've watered again, you can log that too.</p>
      <Button className="justify-self-start" onClick={onAgain}>
        Log another watering
      </Button>
    </Form>
  )
}

/** Opened when someone else did it first and this screen didn't know. Nothing has been saved. */
export function AlreadyDone(props: EntryProps) {
  const { of, everything, onDone, onCancel } = props
  const [entry, setEntry] = useState(props.entry)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const me = useMe()
  const name = nameOf(of, everything)
  const kind = entry.kind === 'FERTILIZE' ? 'FERTILIZE' : 'WATER'
  const done = lowerFirst(careWords[kind])

  async function again() {
    setBusy(true)
    setProblem(undefined)
    try {
      await api.logCare({ to: [target(of)], kinds: [kind], on: today(), seen: [entry.id] })
      await onDone({ id: idOf(of), message: `${name} ${done}.` })
    } catch (err) {
      const newer = err instanceof ApiError && err.already?.[0]?.entry
      if (newer) setEntry(newer)
      else setProblem(`Not saved. ${err instanceof ApiError ? err.message : 'Something went wrong. Try again.'}`)
      setBusy(false)
    }
  }

  return (
    <Sheet title={`${name} was already ${done}`} onLeave={() => !busy && onCancel()}>
      <p aria-live="polite" className="wrap-anywhere">
        {alreadyWords(entry, me)} Yours wasn't saved.
      </p>
      <SheetActions>
        {problem && (
          <p role="alert" className="w-full font-semibold text-warning">
            {problem}
          </p>
        )}
        <Button look="primary" disabled={busy} onClick={onCancel}>
          Leave it
        </Button>
        <Button disabled={busy} onClick={() => void again()}>
          {kind === 'WATER' ? 'Log another watering' : 'Log it again'}
        </Button>
      </SheetActions>
    </Sheet>
  )
}
