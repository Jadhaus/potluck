import {
  apartAdvice,
  otherProblem,
  problemKinds,
  problemOf,
  problemsChecked,
  type Photo,
  type Plant,
  type PlantDetail,
  type Problem,
  type ProblemEnding,
  type ProblemKind,
} from '@potluck/shared'
import { useRef, useState, type MouseEvent } from 'react'
import { api, ApiError, type Everything } from './api'
import { DayField, read, type FormProps, type Saved } from './forms'
import { basisOf, Sources } from './guide'
import { useLoaded } from './lived'
import type { Panel } from './Panel'
import { PhotoStrip } from './photos'
import { Icon, Plate } from './pictures'
import { Sheet } from './Sheet'
import { Button, card, Checkbox, Fold, Form, GoRow, MoreDetails, SelectField, SheetActions, TextField, wholeRow } from './ui'
import { capital, every, nameAll, nearDay, numbered, plantName, today } from './words'

/** As in "Treat for spider mites". */
export const problemName = ({ kind, name }: Pick<Problem, 'kind' | 'name'>) =>
  problemOf(kind)?.name ?? name ?? 'an unknown problem'
const problemTitle = (problem: Problem) => capital(problemOf(problem.kind)?.name ?? problem.name ?? 'Unknown problem')

const isOpen = ({ ended }: Problem) => ended === null
/** Every open problem of some plants, once each, such as "Spider mites, kept apart". */
export function problemFacts(plants: Plant[]): string | undefined {
  const open = plants.flatMap(({ problems }) => problems.filter(isOpen))
  if (open.length === 0) return undefined
  const names = [...new Set(open.map(problemTitle))].map((name, i) => (i === 0 ? name : name.toLowerCase()))
  return [new Intl.ListFormat('en').format(names), open.some(({ apart }) => apart) && 'kept apart']
    .filter(Boolean)
    .join(', ')
}

/** "Treat on Jan 6, spider mites" */
export const problemStatus = (problem: Problem) => `${nextWords(problem)}, ${problemName(problem)}`

const countWords = ({ treatments, times }: Problem) =>
  treatments.length > times ? `${treatments.length} done` : `${treatments.length} of ${times} done`

/** What's next, such as "Treat on Jan 6". */
function nextWords({ next, ended }: Problem): string {
  if (ended) return `${ended.how === 'GONE' ? 'Gone' : 'Stopped'} on ${nearDay(ended.on)}`
  if (!next) return ''
  const now = next.on <= today()
  if (next.job === 'TREAT') return now ? 'Ready to treat' : `Treat on ${nearDay(next.on)}`
  return now ? "See if it's gone" : `See if it's gone on ${nearDay(next.on)}`
}

/** A plant's problem with something to do, or a treatment from today that can still be undone. */
export interface Step {
  plant: Plant
  problem: Problem
  /** Today's treatment. */
  done?: string
}

export const listSteps = (plants: Plant[]): Step[] =>
  plants.flatMap((plant) =>
    plant.problems.filter(isOpen).map((problem) => {
      const [last] = problem.treatments
      return { plant, problem, done: last?.on === today() ? last.id : undefined }
    }),
  )
export const isReady = ({ problem: { next }, done }: Step) => !done && next !== null && next.on <= today()

/** On Today, apart from the rooms: a treatment is for one plant, and never part of a round. */
export function Treatments(props: {
  steps: Step[]
  everything: Everything
  open: (event: MouseEvent<HTMLElement>, panel: Panel) => void
  /** Never fails. */
  refresh: () => Promise<void>
  say: (saved: Saved) => void
}) {
  const { steps, everything, open, refresh, say } = props
  const [busy, setBusy] = useState<string[]>([])
  const running = useRef(new Set<string>())
  const [troubles, setTroubles] = useState<Record<string, string>>({})
  const names = nameAll(everything)
  if (steps.length === 0) return null

  async function toggle({ plant, problem: { id }, done }: Step) {
    if (running.current.has(id)) return
    running.current.add(id)
    setBusy((now) => [...now, id])
    setTroubles((now) => ({ ...now, [id]: '' }))
    try {
      await (done ? api.removeTreatment(done) : api.treat(id, today()))
      await refresh()
      say({ id: undefined, message: `${plantName(plant)}${done ? ': undone' : ' treated'}.` })
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Try again.'
      setTroubles((now) => ({ ...now, [id]: `Not saved. ${message}` }))
    } finally {
      running.current.delete(id)
      setBusy((now) => now.filter((one) => one !== id))
    }
  }

  return (
    <section aria-labelledby="treatments" className="grid gap-1">
      <h2 id="treatments" className="flex min-h-11 items-center text-[1.375rem] leading-[1.15]">
        Treatments
      </h2>
      <ul className={`${card} divide-y divide-line py-0`}>
        {steps.map((step) => {
          const { plant, problem, done } = step
          const name = names.plants.get(plant.id) ?? plantName(plant)
          const isDone = Boolean(done) !== busy.includes(problem.id)
          const treating = done || problem.next?.job === 'TREAT'
          return (
            <li key={problem.id} className="py-2.5">
              <div className="relative flex items-center gap-3">
                <Plate of="plant" id={plant.id} photo={plant.photo} />
                <div className="min-w-0 flex-1 wrap-anywhere">
                  <h3 className="text-lg leading-[1.2]">
                    <button
                      type="button"
                      aria-label={`${name}, ${problemName(problem)}`}
                      className={wholeRow}
                      onClick={(event) =>
                        open(event, { show: 'problem', plantId: plant.id, problemId: problem.id })
                      }
                    >
                      {plantName(plant)}
                    </button>
                  </h3>
                  {plant.placement?.location && (
                    <p className="text-[0.9375rem] text-muted">{plant.placement.location.name}</p>
                  )}
                  <p className="flex min-h-11 items-center gap-1.5 text-[0.9375rem] leading-[1.3]">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-tag-check text-tag-check-ink">
                      <Icon of={treating ? 'treat' : 'check'} className="size-[15px]" />
                    </span>
                    {isDone ? (
                      <span className="text-muted">Done. Tap again to undo.</span>
                    ) : (
                      <span className="text-balance">
                        <span className="font-semibold">{treating ? 'Treat' : "See if it's gone"}</span>
                        <span className="text-muted">
                          {treating ? ` for ${problemName(problem)}` : `, ${problemName(problem)}`}
                        </span>
                      </span>
                    )}
                  </p>
                </div>
                {treating ? (
                  <button
                    type="button"
                    aria-pressed={isDone}
                    aria-label={`${name} treated for ${problemName(problem)}`}
                    className="group relative grid size-11 shrink-0 place-items-center self-end rounded-full"
                    onClick={() => void toggle(step)}
                  >
                    <span
                      className={`grid size-[34px] place-items-center rounded-full border-2 ${
                        isDone
                          ? 'border-accent bg-action text-action-ink'
                          : 'border-muted text-transparent group-hover:bg-soft'
                      }`}
                    >
                      <Icon of="tick" className="size-5" />
                    </span>
                  </button>
                ) : (
                  <span className="pointer-events-none grid size-11 shrink-0 place-items-center self-end text-muted">
                    <Icon of="more" className="size-5" />
                  </span>
                )}
              </div>
              {troubles[problem.id] && (
                <p role="alert" className="font-semibold text-warning">
                  {troubles[problem.id]}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** In a plant's details: what it has now, a way to add one, and what it had. */
export function ProblemRows(props: { plant: Plant; onProblem: (problem: Problem) => void; onAdd?: () => void }) {
  const { plant, onProblem, onAdd } = props
  // A plant that's gone has no treatment going on.
  const now = plant.ended ? [] : plant.problems.filter(isOpen)
  const past = plant.problems.filter((problem) => !now.includes(problem))
  return (
    <>
      {now.map((problem) => (
        <GoRow key={problem.id} title={problemTitle(problem)} value={nextWords(problem)} onClick={() => onProblem(problem)} />
      ))}
      {onAdd && <GoRow title="Pest or disease" value={now.length > 0 ? 'Add another' : 'Add one'} onClick={onAdd} />}
      {past.length > 0 && (
        <Fold as="h3" title="Past problems" value={past.length}>
          <ul className="divide-y divide-line">
            {past.map((problem) => (
              <li key={problem.id} className="relative flex min-h-12 items-center gap-3 py-1.5">
                <div className="min-w-0 flex-1 wrap-anywhere">
                  <button type="button" className={`font-semibold ${wholeRow}`} onClick={() => onProblem(problem)}>
                    {problemTitle(problem)}
                  </button>
                  <p className="text-[0.9375rem] text-muted">
                    {['Found ' + nearDay(problem.on), nextWords(problem)].filter(Boolean).join('\u00a0· ')}
                  </p>
                </div>
                <Icon of="more" className="size-5 shrink-0 text-muted" />
              </li>
            ))}
          </ul>
        </Fold>
      )}
    </>
  )
}

/** What to look for, what to do, and where that comes from. */
function Advice({ kind }: { kind: ProblemKind }) {
  const entry = problemOf(kind)
  if (!entry) return null
  return (
    <div className="grid gap-2">
      <p>{entry.signs}</p>
      <ol className="grid list-decimal gap-1 pl-5">
        {entry.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p>{apartAdvice.says}</p>
      <p className="text-muted">Follow the label of any product you use, and check that it suits your plant.</p>
    </div>
  )
}

/** Records a problem, or corrects one. The rest of the form waits until it's known what it is. */
export function ProblemForm(props: Omit<FormProps, 'onDone'> & {
  plant: Plant
  problem?: Problem
  onDone: (saved: Saved, before: Problem[]) => Promise<void>
}) {
  const { plant, problem, everything, onDone, onCancel } = props
  const [kind, setKind] = useState<ProblemKind | ''>(problem?.kind ?? '')
  const name = nameAll(everything).plants.get(plant.id) ?? plantName(plant)
  const entry = kind ? problemOf(kind) : undefined
  // What was saved stays while the kind does.
  const start = problem?.kind === kind ? problem : undefined

  async function save(data: FormData) {
    const fields = {
      kind: read(data, 'kind') as ProblemKind,
      name: read(data, 'name'),
      on: read(data, 'on') ?? '',
      notes: read(data, 'notes'),
      treatment: read(data, 'treatment'),
      everyDays: Number(read(data, 'everyDays')),
      times: Number(read(data, 'times')),
      apart: data.has('apart'),
    }
    await (problem
      ? api.editProblem(problem.id, fields)
      : api.addProblem(plant.id, { ...fields, treated: data.has('treated') }))
    await onDone({ id: plant.id, message: problem ? 'Changes saved.' : `${plantName(plant)}: problem saved.` }, plant.problems)
  }

  return (
    <Form
      title={problem ? `Edit ${problemName(problem)}` : `What's wrong with ${name}?`}
      submit={problem ? 'Save changes' : 'Save'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <SelectField
        label="Pest or disease"
        name="kind"
        required
        value={kind}
        onChange={(event) => setKind(event.target.value as ProblemKind)}
      >
        <option value="" disabled>
          Choose…
        </option>
        {problemKinds.map((one) => (
          <option key={one} value={one}>
            {capital(problemOf(one)?.name ?? "Something else, or I'm not sure")}
          </option>
        ))}
      </SelectField>
      {!kind && (
        <Fold as="h3" title="Not sure? What to look for">
          <dl className="grid gap-3">
            {problemKinds.map((one) => {
              const known = problemOf(one)
              return (
                known && (
                  <div key={one}>
                    <dt className="font-semibold">{capital(known.name)}</dt>
                    <dd>{known.signs}</dd>
                  </div>
                )
              )
            })}
          </dl>
        </Fold>
      )}
      {kind && (
        <div key={kind} className="grid gap-4">
          {!problem && <Advice kind={kind} />}
          {kind === 'OTHER' && (
            <TextField label="What it is" name="name" maxLength={100} defaultValue={start?.name ?? ''} />
          )}
          <DayField label="Day you found it" start={problem?.on} />
          <TextField
            label="Treatment"
            name="treatment"
            maxLength={500}
            defaultValue={start ? (start.treatment ?? '') : (entry?.treatment ?? '')}
          />
          {!problem && <Checkbox label="I treated it that day" name="treated" />}
          <Checkbox label="Keeping it apart from other plants" name="apart" defaultChecked={problem?.apart} />
          <MoreDetails open={Boolean(problem)}>
            <TextField
              label="Days between treatments"
              name="everyDays"
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={365}
              defaultValue={start?.everyDays ?? entry?.again.days ?? otherProblem.days}
              hint={entry ? basisOf(entry.again) : "It's also how long to wait before Today asks if it's gone."}
            />
            <TextField
              label="How many treatments"
              name="times"
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={99}
              defaultValue={start?.times ?? entry?.times ?? otherProblem.times}
              hint="After the last one, Today asks if it's gone."
            />
            <TextField label="Notes" name="notes" maxLength={1000} defaultValue={problem?.notes ?? ''} />
          </MoreDetails>
        </div>
      )}
    </Form>
  )
}

/** One problem: what's next, what was done and how it looks. */
export function ProblemSheet(props: {
  plant: Plant
  problem: Problem
  everything: Everything
  /** Reloads and closes, or stays here to show what changed. */
  onDone: (saved: Saved, stay?: true) => Promise<void>
  onEdit: () => void
  onNearby: () => void
  onRemove: () => void
  onPhoto: (photo: Photo) => void
  onClose: () => void
  closeWords?: string
}) {
  const { plant, problem, everything, onDone, onClose } = props
  const state = useLoaded<PlantDetail>(api.plant, plant.id)
  const detail = typeof state === 'object' ? state : undefined
  const [busy, setBusy] = useState(false)
  const [trouble, setTrouble] = useState<string>()
  const { treatments, next, ended, apart, nearbyOn, treatment, notes } = problem
  const entry = problemOf(problem.kind)
  const name = nameAll(everything).plants.get(plant.id) ?? plantName(plant)
  const [last] = treatments
  const treatedToday = last?.on === today()
  const open = !ended && !plant.ended
  const undo = numbered(treatments.map(({ on }) => `Remove treatment from ${nearDay(on)}`))

  async function run(action: () => Promise<unknown>, message: string, stay?: true) {
    setBusy(true)
    setTrouble(undefined)
    try {
      await action()
      await onDone({ id: plant.id, message }, stay)
    } catch (err) {
      setTrouble(`Not saved. ${err instanceof ApiError ? err.message : 'Something went wrong. Try again.'}`)
    } finally {
      setBusy(false)
    }
  }
  const end = (how: ProblemEnding['how'], message: string) =>
    void run(() => api.endProblem(problem.id, { how, on: today() }), message)
  const gone = () => end('GONE', `${plantName(plant)}: ${problemName(problem)} gone.`)

  return (
    <Sheet title={problemTitle(problem)} onLeave={() => !busy && onClose()}>
      <p className="-mt-3 wrap-anywhere text-muted">
        {[name, `Found ${nearDay(problem.on)}`, open && apart && 'Kept apart'].filter(Boolean).join('\u00a0· ')}
      </p>
      {(open || ended) && <p className="font-semibold">{nextWords(problem)}</p>}
      {treatment && <p className="-mt-2 wrap-anywhere">{treatment}</p>}
      {open && (
        <div className="grid grid-cols-2 gap-3">
          {next?.job === 'CHECK' && next.on <= today() ? (
            <>
              <Button look="primary" disabled={busy} onClick={gone}>
                It's gone
              </Button>
              <Button
                disabled={busy}
                onClick={() =>
                  void run(() => api.stillThere(problem.id), `${plantName(plant)}: ready to treat again.`, true)
                }
              >
                Still there
              </Button>
            </>
          ) : (
            <>
              <Button
                look={next?.job === 'TREAT' && next.on <= today() ? 'primary' : 'secondary'}
                disabled={busy || treatedToday}
                onClick={() => void run(() => api.treat(problem.id, today()), `${plantName(plant)} treated.`)}
              >
                {treatedToday ? 'Treated today' : 'I treated it'}
              </Button>
              <Button disabled={busy} onClick={gone}>
                It's gone
              </Button>
            </>
          )}
        </div>
      )}
      {trouble && (
        <p role="alert" className="font-semibold text-warning">
          {trouble}
        </p>
      )}
      {notes && <p className="wrap-anywhere">{notes}</p>}
      {detail && (
        <PhotoStrip
          plant={plant}
          photos={detail.photos.filter(({ on }) => on >= problem.on && (!ended || on <= ended.on))}
          onOpen={props.onPhoto}
          onAdded={(photo) => onDone({ id: plant.id, message: `Photo from ${nearDay(photo.on)} added.` }, true)}
        />
      )}
      {state === 'failed' && <p role="alert">Couldn't load the photos. Close this and try again.</p>}
      <div className="divide-y divide-line border-t border-line">
        <Fold as="h3" title="Treatments" value={treatments.length === 0 ? 'None yet' : countWords(problem)}>
          {!ended && (
            <p className="text-muted">
              {problem.times === 1 ? '1 planned' : `${problem.times} planned, ${every(problem.everyDays)}`}.
            </p>
          )}
          <ol className="divide-y divide-line">
            {treatments.map(({ id, on, by }, i) => (
              <li key={id} className="flex min-h-12 items-center gap-3">
                <span className="min-w-0 flex-1 wrap-anywhere">
                  {[nearDay(on), by?.name].filter(Boolean).join('\u00a0· ')}
                </span>
                {open && (
                  <Button
                    look="quiet"
                    aria-label={undo[i]}
                    disabled={busy}
                    onClick={() => void run(() => api.removeTreatment(id), 'Treatment removed.', true)}
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ol>
        </Fold>
        {entry && (
          <Fold as="h3" title="What to do">
            <Advice kind={problem.kind} />
            <Sources of={[...entry.sources, ...entry.again.sources, ...apartAdvice.sources]} checked={problemsChecked} />
          </Fold>
        )}
        {open && neighbours(plant, problem, everything).length > 0 && (
          <GoRow
            title="Plants near it"
            value={nearbyOn ? `Checked ${nearDay(nearbyOn)}` : 'Not checked yet'}
            onClick={props.onNearby}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-x-5">
        {open && (
          <Button look="quiet" disabled={busy} onClick={() => end('STOPPED', `${plantName(plant)}: treatment stopped.`)}>
            Stop treating it
          </Button>
        )}
        {ended && !plant.ended && (
          <Button
            look="quiet"
            disabled={busy}
            onClick={() => void run(() => api.reopenProblem(problem.id), 'Treatment is on again.', true)}
          >
            It's still there
          </Button>
        )}
        <Button look="quiet" disabled={busy} onClick={props.onRemove}>
          Remove
        </Button>
      </div>
      <SheetActions>
        <Button disabled={busy} onClick={props.onEdit}>
          Edit
        </Button>
        <Button className="ml-auto" disabled={busy} onClick={onClose}>
          {props.closeWords ?? 'Close'}
        </Button>
      </SheetActions>
    </Sheet>
  )
}

/** The plants it could have reached that aren't known to have it: in the same pot first, then the room. */
export function neighbours(plant: Plant, problem: Problem, { plants }: Everything): Plant[] {
  const potOf = ({ placement }: Plant) => placement?.container?.id
  const roomOf = ({ placement }: Plant) => placement?.location?.id
  const has = ({ problems }: Plant) =>
    problems.some((one) => isOpen(one) && one.kind === problem.kind && one.name === problem.name)
  const others = plants.filter((other) => other.id !== plant.id && !has(other))
  const samePot = others.filter((other) => potOf(plant) !== undefined && potOf(other) === potOf(plant))
  const reaches = problemOf(problem.kind)?.near !== 'POT'
  const sameRoom = reaches
    ? others.filter((other) => !samePot.includes(other) && roomOf(plant) !== undefined && roomOf(other) === roomOf(plant))
    : []
  return [...samePot, ...sameRoom]
}

/** Which of the plants near it have it too. Those get the same treatment. */
export function CheckNearby(props: FormProps & { plant: Plant; problem: Problem }) {
  const { plant, problem, everything, onDone, onCancel } = props
  const near = neighbours(plant, problem, everything)
  const names = nameAll(everything).plants
  const potId = plant.placement?.container?.id

  async function save(data: FormData) {
    const plantIds = data.getAll('plantIds').map(String)
    await api.checkNearby(problem.id, { on: today(), plantIds })
    const more = plantIds.length === 1 ? '1 more plant to treat' : `${plantIds.length} more plants to treat`
    await onDone({ id: plant.id, message: plantIds.length > 0 ? `${more}.` : 'Nearby plants checked.' })
  }

  return (
    <Form title="Check the plants near it" submit="I've checked them" cancel="Later" onSubmit={save} onCancel={onCancel}>
      <p>
        {capital(problemName(problem))} can spread. Tick any plant that has it too, and it gets the same
        treatment. Leave them all empty if you found nothing.
      </p>
      <ul className="grid">
        {near.map((other) => (
          <li key={other.id}>
            <Checkbox
              name="plantIds"
              value={other.id}
              label={names.get(other.id) ?? plantName(other)}
              hint={potId && other.placement?.container?.id === potId ? 'In the same pot' : undefined}
            />
          </li>
        ))}
      </ul>
    </Form>
  )
}

export function RemoveProblem(props: FormProps & { plant: Plant; problem: Problem }) {
  const { plant, problem, onDone, onCancel } = props
  const count = problem.treatments.length
  async function remove() {
    await api.removeProblem(problem.id)
    await onDone({ id: plant.id, message: `${capital(problemName(problem))} removed.` })
  }
  return (
    <Form
      title={`Remove ${problemName(problem)}?`}
      submit="Remove it"
      danger
      cancel="Keep it"
      onSubmit={remove}
      onCancel={onCancel}
    >
      <p>
        This deletes it from {plantName(plant)}
        {count > 0 && `, with ${count === 1 ? 'its treatment' : `all ${count} treatments`}`}. It can't be
        undone. Photos stay.
      </p>
      <p>Only remove one you added by mistake. If it's gone, choose “It's gone” instead.</p>
    </Form>
  )
}
