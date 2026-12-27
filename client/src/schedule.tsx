import type { Due, NextCare, Plant, Schedule, ScheduleKind, ScheduleNumbers, Season } from '@potluck/shared'
import { useState, type ReactNode } from 'react'
import { api } from './api'
import { read, type FormProps } from './forms'
import { Button, Form, SelectField, TextField } from './ui'
import { careStatus, dayWords, nameAll, numbered, plantName, today } from './words'

const inWater = (plant: Plant) => plant.placement?.kind === 'WATER'
const kindsFor = (plant: Plant): ScheduleKind[] =>
  inWater(plant) ? ['CHANGE_WATER'] : ['WATER', 'FERTILIZE']

const winterMatters = (numbers: ScheduleNumbers | null) =>
  numbers !== null &&
  (numbers.pausesInWinter || (numbers.winterDays ?? numbers.days) !== numbers.days)

/** Whether any date here depends on when winter is. */
export const needsSeason = (plants: { schedule: Schedule }[]) =>
  plants.some(({ schedule }) => winterMatters(schedule.WATER) || winterMatters(schedule.FERTILIZE))

/** Whether one plant in a pot needs something at least twice as often as another. */
export function clashes(plants: Plant[], kind: 'WATER' | 'FERTILIZE'): boolean {
  const all = plants.flatMap(({ schedule }) => schedule[kind] ?? [])
  const farApart = (days: number[]) =>
    days.length > 1 && Math.max(...days) >= 2 * Math.min(...days)
  const awake = all.filter((numbers) => !numbers.pausesInWinter)
  return (
    farApart(all.map(({ days }) => days)) ||
    farApart(awake.map(({ days, winterDays }) => winterDays ?? days)) ||
    (awake.length > 0 && awake.length < all.length)
  )
}

const every = (days: number) => (days === 1 ? 'every day' : `every ${days} days`)
const verbs = {
  WATER: 'Water',
  FERTILIZE: 'Fertilize',
  CHANGE_WATER: 'Change the water',
} satisfies Record<ScheduleKind, string>

function numberWords(kind: ScheduleKind, numbers: ScheduleNumbers): string {
  const winter = numbers.pausesInWinter
    ? ', paused in winter'
    : winterMatters(numbers)
      ? `, ${every(numbers.winterDays ?? numbers.days)} in winter`
      : ''
  return `${verbs[kind]} ${every(numbers.days)}${winter}.`
}

/** Why it's that day, such as "11 days after Oct 10, 2026: between 7 in the growing season and 14 in winter". */
function reason(due: Extract<Due, { on: string }>): string {
  const { days, winterDays, pausesInWinter } = due.numbers
  const from = dayWords(due.last)
  // It may have been due before winter started, so the days in between explain nothing.
  if (due.paused) {
    return `${every(days).replace('e', 'E')}, last on ${from}. It waits until winter is over.`
  }
  if (pausesInWinter && due.season !== 'GROWING') {
    return `${days === 1 ? '1 day' : `${days} days`} after ${from}, not counting winter.`
  }
  const waited = Math.round((Date.parse(due.on) - Date.parse(due.last)) / (24 * 60 * 60 * 1000))
  const why = {
    ALL_YEAR: 'the same all year',
    GROWING: 'its growing season number',
    WINTER: 'its winter number',
    BETWEEN: `between ${days} in the growing season and ${winterDays ?? days} in winter`,
  }[due.season]
  return `${waited === 1 ? '1 day' : `${waited} days`} after ${from}: ${why}.`
}

/** Whose date it is in a shared pot, and which plants it couldn't take into account. */
function whose(due: Extract<Due, { on: string }>, together: Plant[]): string {
  if (together.length < 2) return ''
  const name = (id: string) => plantName(together.find((plant) => plant.id === id) ?? together[0]!)
  if (due.uncounted.length === 0) return ` This is for ${name(due.plantId)}, which needs it first.`
  const others = new Intl.ListFormat('en').format(due.uncounted.map(name))
  return ` This is for ${name(due.plantId)}. Not counted, with no date yet: ${others}.`
}

function DateLine({ due, job, together }: { due: Due; job: ScheduleKind; together: Plant[] }) {
  const [what, log] = {
    WATER: ['watering', 'watered'],
    FERTILIZE: ['fertilizer', 'fertilized'],
    CHANGE_WATER: ['water change', 'watered'],
  }[job]
  if (due.on !== null) {
    return (
      <p className="wrap-anywhere">
        <span className="block font-semibold">{careStatus(due, job)}</span>
        <span className="block text-muted">{reason(due)}{whose(due, together)}</span>
      </p>
    )
  }
  if (due.why === 'PAUSED') return <p className="font-semibold">Fertilizer is paused for winter</p>
  const missing = {
    OUTDOORS: '',
    NO_NUMBER: 'Set how often first.',
    NEVER_DONE: `Log when it was last ${log}. A rough day is fine.`,
    NO_SEASON: "Potluck needs to know when it's winter first.",
  }[due.why]
  return (
    <p>
      <span className="block font-semibold">No {what} date yet</span>
      <span className="block text-muted">{missing}</span>
    </p>
  )
}

/** What's next for a pot or a plant, why, and the numbers behind it. */
export function NextUp(props: {
  next: NextCare | null
  /** Everything in the pot, or just the plant if it has none. */
  together: Plant[]
  /** Whose numbers can be changed here. */
  shown: Plant[]
  season: Season | null
  onSchedule: (plant: Plant) => void
  onSeason: () => void
}) {
  const { next, together, shown, season, onSchedule, onSeason } = props
  if (!next) return null
  const heading = <h3 className="text-lg leading-[1.15]">Next care{together.length > 1 && ' for the whole pot'}</h3>
  if (next.water.on === null && next.water.why === 'OUTDOORS') {
    return (
      <>
        {heading}
        <p>
          No dates outdoors yet, because Potluck can't see the weather.
          {!together.some(inWater) && ' Check the soil instead.'}
        </p>
      </>
    )
  }
  const clash = (['WATER', 'FERTILIZE'] as const).filter((kind) => clashes(together, kind))
  const labels = numbered(shown.map((plant) => `schedule for ${plantName(plant)}`))
  const set = (plant: Plant) => kindsFor(plant).some((kind) => plant.schedule[kind])
  return (
    <>
      {heading}
      <DateLine
        due={next.water}
        job={next.fertilizer ? 'WATER' : 'CHANGE_WATER'}
        together={together}
      />
      {next.fertilizer && (
        <DateLine due={next.fertilizer} job="FERTILIZE" together={together} />
      )}
      {needsSeason(together) && !season && (
        <Button className="justify-self-start" onClick={onSeason}>
          Set when it's winter
        </Button>
      )}
      {clash.length > 0 && (
        <p className="border-t border-line pt-3">
          <strong className="block">These plants need different care</strong>
          {clash.includes('WATER')
            ? 'Watering follows the one that needs it first, so the others could get too much. Check the soil before you water, or give them separate pots.'
            : 'Fertilizer follows the one that needs it first, so the others could get too much.'}
        </p>
      )}
      <ul className="grid gap-3 border-t border-line pt-3">
        {shown.map((plant, i) => (
          <li key={plant.id} className="flex items-center gap-3 wrap-anywhere">
            <div className="min-w-0 flex-1">
              {(shown.length > 1 || together.length > 1) && (
                <span className="block font-semibold">{plantName(plant)}</span>
              )}
              {set(plant) ? (
                kindsFor(plant).map((kind) => {
                  const numbers = plant.schedule[kind]
                  return (
                    numbers && (
                      <span key={kind} className="block text-muted">
                        {numberWords(kind, numbers)}
                      </span>
                    )
                  )
                })
              ) : (
                <span className="block text-muted">No schedule yet.</span>
              )}
            </div>
            <Button
              look="quiet"
              aria-label={`${set(plant) ? 'Change' : 'Set'} ${labels[i]}`}
              onClick={() => onSchedule(plant)}
            >
              {set(plant) ? 'Change schedule' : 'Set schedule'}
            </Button>
          </li>
        ))}
      </ul>
    </>
  )
}

const DaysField = (props: { label: string; name: string; start?: number | null; required?: boolean }) => (
  <TextField
    label={props.label}
    name={props.name}
    type="number"
    inputMode="numeric"
    min="1"
    max="365"
    step="1"
    required={props.required}
    defaultValue={props.start ?? ''}
  />
)
const readDays = (data: FormData, name: string) => {
  const days = read(data, name)
  return days === null ? null : Number(days)
}

type Winter = 'SAME' | 'DIFFERENT' | 'PAUSED'

/** One job's number, and what winter does to it. */
function useNumbers(kind: 'WATER' | 'FERTILIZE', start: ScheduleNumbers | null) {
  const [winter, setWinter] = useState<Winter>(
    start?.pausesInWinter ? 'PAUSED' : winterMatters(start) ? 'DIFFERENT' : 'SAME',
  )
  const between = kind === 'WATER' ? 'Days between waterings' : 'Days between fertilizing'
  const fields: ReactNode = (
    <>
      <DaysField label={between} name={kind} start={start?.days} required={winter !== 'SAME'} />
      <SelectField
        label={kind === 'WATER' ? 'Watering in winter' : 'Fertilizer in winter'}
        optional={false}
        name={`${kind}-in-winter`}
        value={winter}
        onChange={(e) => setWinter(e.target.value as Winter)}
      >
        <option value="SAME">Same as the rest of the year</option>
        <option value="DIFFERENT">A different number of days</option>
        {kind === 'FERTILIZE' && <option value="PAUSED">Paused until winter is over</option>}
      </SelectField>
      {winter === 'DIFFERENT' && (
        <DaysField
          label={`${between} in winter`}
          name={`${kind}-winter`}
          start={start?.winterDays}
          required
        />
      )}
    </>
  )
  function get(data: FormData): ScheduleNumbers | null {
    const days = readDays(data, kind)
    if (days === null) return null
    return {
      days,
      winterDays: winter === 'DIFFERENT' ? readDays(data, `${kind}-winter`) : null,
      pausesInWinter: winter === 'PAUSED',
    }
  }
  return { fields, get }
}

export function ScheduleForm(
  props: FormProps & {
    plant: Plant
    /** Saved, but there's no date until Potluck knows when it's winter. */
    onNeedsSeason: FormProps['onDone']
  },
) {
  const { plant, everything, onDone, onCancel, onNeedsSeason } = props
  const water = useNumbers('WATER', plant.schedule.WATER)
  const fertilizer = useNumbers('FERTILIZE', plant.schedule.FERTILIZE)
  const name = nameAll(everything).plants.get(plant.id) ?? plantName(plant)

  async function save(data: FormData) {
    const days = readDays(data, 'CHANGE_WATER')
    const saved = await api.setSchedule(
      plant.id,
      inWater(plant)
        ? { CHANGE_WATER: days === null ? null : { days, winterDays: null, pausesInWinter: false } }
        : { WATER: water.get(data), FERTILIZE: fertilizer.get(data) },
    )
    const result = { id: plant.id, message: `Schedule saved for ${name}.` }
    if (!everything.season && needsSeason([saved])) await onNeedsSeason(result)
    else await onDone(result)
  }

  return (
    <Form title={`Schedule for ${name}`} submit="Save schedule" onSubmit={save} onCancel={onCancel}>
      <p className="text-muted">
        Potluck uses your numbers as they are.{' '}
        {inWater(plant)
          ? "Leave it empty if you don't want a date."
          : "Leave one empty if you don't want a date for it."}
      </p>
      {inWater(plant) ? (
        <DaysField
          label="Days between water changes"
          name="CHANGE_WATER"
          start={plant.schedule.CHANGE_WATER?.days}
        />
      ) : (
        <>
          {water.fields}
          {fertilizer.fields}
        </>
      )}
    </Form>
  )
}

export function SeasonForm({ everything, onDone, onCancel }: FormProps) {
  const { season } = everything
  const [kind, setKind] = useState<Season['kind']>(season?.kind ?? 'DAY_LENGTH')
  const latitude = season?.kind === 'DAY_LENGTH' ? season.latitude : undefined

  async function save(data: FormData) {
    await api.setSeason(
      kind === 'DAY_LENGTH'
        ? { kind, latitude: Number(read(data, 'latitude')) * (read(data, 'half') === 'S' ? -1 : 1) }
        : { kind },
    )
    await onDone({ id: 'title', message: 'Winter setting saved.' })
  }

  return (
    <Form title="When is it winter?" submit="Save setting" onSubmit={save} onCancel={onCancel}>
      <p className="text-muted">
        This only changes dates for plants that need something different in winter.
      </p>
      <SelectField
        label="How Potluck knows"
        required
        name="season"
        value={kind}
        onChange={(e) => setKind(e.target.value as Season['kind'])}
      >
        <option value="DAY_LENGTH">From the length of the day</option>
        <option value="GROWING">I'll switch it: growing season now</option>
        <option value="WINTER">I'll switch it: winter now</option>
      </SelectField>
      {kind === 'DAY_LENGTH' ? (
        <>
          <TextField
            label="Latitude, in whole degrees"
            name="latitude"
            type="number"
            inputMode="numeric"
            min="0"
            max="90"
            step="1"
            required
            defaultValue={latitude === undefined ? '' : Math.abs(latitude)}
          />
          <SelectField
            label="North or south of the equator"
            required
            name="half"
            defaultValue={latitude !== undefined && latitude < 0 ? 'S' : 'N'}
          >
            <option value="N">North</option>
            <option value="S">South</option>
          </SelectField>
          <p className="text-muted">
            A rough number is enough: Paris is 49 north, and Sydney is 34 south. It's saved only in
            your own Potluck. Winter then comes and goes gradually.
          </p>
        </>
      ) : (
        <p className="text-muted">Dates won't change with the seasons until you switch this.</p>
      )}
    </Form>
  )
}

/** One line for a pot's or plant's row in the list. */
export const rowStatus = (next: NextCare | null, lastWatered: string | undefined) => {
  const last = lastWatered && `Last watered ${lastWatered}`
  if (!next || (next.water.on === null && next.water.why === 'OUTDOORS')) return last
  const { water, fertilizer } = next
  if (water.on === null) return lastWatered ? `No date yet, last watered ${lastWatered}` : 'No date yet'
  const status = careStatus(water, fertilizer ? 'WATER' : 'CHANGE_WATER')
  return water.on < today() && lastWatered ? `${status}, last watered ${lastWatered}` : status
}
