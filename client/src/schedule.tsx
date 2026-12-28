import {
  guide,
  type Due,
  type NextCare,
  type Plant,
  type ScheduleKind,
  type ScheduleNumbers,
  type Season,
} from '@potluck/shared'
import { useState, type ReactNode } from 'react'
import { api } from './api'
import { read, type FormProps } from './forms'
import { dryEnough, origin, strength } from './guide'
import { Button, Form, SelectField, TextField } from './ui'
import { askOn, careStatus, dayWords, every, nameAll, numbered, plantName, today } from './words'

const inWater = (plant: Plant) => plant.placement?.kind === 'WATER'
const kindsFor = (plant: Plant): ScheduleKind[] =>
  inWater(plant) ? ['CHANGE_WATER'] : ['WATER', 'FERTILIZE']

const winterMatters = (numbers: ScheduleNumbers | null) =>
  numbers !== null &&
  (numbers.pausesInWinter || (numbers.winterDays ?? numbers.days) !== numbers.days)

/** Whether any date here depends on when winter is. */
export const needsSeason = (plants: Plant[]) =>
  plants.some((plant) => kindsFor(plant).some((kind) => winterMatters(plant.schedule[kind])))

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
function reason(due: Extract<Due, { on: string }>, whose: string): string {
  const { days, winterDays, pausesInWinter } = due.numbers
  const from = dayWords(due.last)
  // It may have been due before winter started, so the days in between explain nothing.
  if (due.paused) {
    return `${every(days).replace('e', 'E')}, last on ${from}${whose && `: ${whose}`}. It waits until winter is over.`
  }
  if (pausesInWinter && due.season !== 'GROWING') {
    return `${days === 1 ? '1 day' : `${days} days`} after ${from}, not counting winter${whose && `: ${whose}`}.`
  }
  const waited = Math.round((Date.parse(due.on) - Date.parse(due.last)) / (24 * 60 * 60 * 1000))
  const why = {
    ALL_YEAR: whose || 'the same all year',
    GROWING: whose ? `${whose} in the growing season` : 'its growing season number',
    WINTER: whose ? `${whose} in winter` : 'its winter number',
    BETWEEN: `between ${days} in the growing season and ${winterDays ?? days} in winter${whose && `, ${whose}`}`,
  }[due.season]
  return `${waited === 1 ? '1 day' : `${waited} days`} after ${from}: ${why}.`
}

/** Whose date it is in a shared pot, and which plants it couldn't take into account. */
function whose(due: Extract<Due, { on: string }>, job: ScheduleKind, together: Plant[]): string {
  if (together.length < 2) return ''
  const name = (id: string) => plantName(together.find((plant) => plant.id === id) ?? together[0]!)
  if (due.uncounted.length === 0) {
    // Someone may have wanted no date for the others, so there's nothing to be first of.
    const compared = together.some((plant) => plant.id !== due.plantId && plant.schedule[job])
    return ` This is for ${name(due.plantId)}${compared ? ', which needs it first' : ''}.`
  }
  const others = new Intl.ListFormat('en').format(due.uncounted.map(name))
  return ` This is for ${name(due.plantId)}. Not counted, with no date yet: ${others}.`
}

/** What someone chose instead of the usual day. */
function putOff({ postponed }: Extract<Due, { on: string }>): string {
  if (!postponed) return ''
  return postponed.until
    ? ` Put off until ${dayWords(postponed.until)}.`
    : ` It was skipped on ${dayWords(postponed.on)}, so it counts from then.`
}

const plantOf = (due: Due, plants: Plant[]) =>
  due.on === null ? undefined : plants.find(({ id }) => id === due.plantId)

/** What to check or use on the day, from the care guide. */
function onTheDay(due: Extract<Due, { on: string }>, job: ScheduleKind, plant: Plant | undefined) {
  const dry = job === 'WATER' && dryEnough(plant, due.winterNow)
  const amount = job === 'FERTILIZE' && strength(plant)
  return dry ? ` if ${dry}` : amount ? `, at ${amount} strength` : ''
}

/** The instruction in as few words as it takes, such as "Water" and " if dry on top". */
export function taskWords(due: Extract<Due, { on: string }>, job: ScheduleKind, plants: Plant[]) {
  const more = onTheDay(due, job, plantOf(due, plants))
  return {
    verb: verbs[job],
    more: more.replace(/^ if the soil is /, ' if ').replace(/^,/, ''),
  }
}

/** Why it's that day, whose number it is, and whether someone put it off. */
export const whyThen = (due: Extract<Due, { on: string }>, job: ScheduleKind, together: Plant[]) =>
  `${reason(due, origin(due, job, plantOf(due, together)))}${putOff(due)}${whose(due, job, together)}`

function DateLine({ due, job, together }: { due: Due; job: ScheduleKind; together: Plant[] }) {
  const [what, log] = {
    WATER: ['watering', 'watered'],
    FERTILIZE: ['fertilizer', 'fertilized'],
    CHANGE_WATER: ['water change', 'watered'],
  }[job]
  if (due.on !== null) {
    const plant = plantOf(due, together)
    return (
      <p className="wrap-anywhere">
        <span className="block font-semibold">
          {careStatus(due, job, onTheDay(due, job, plant))}
        </span>
        <span className="block text-muted">{whyThen(due, job, together)}</span>
      </p>
    )
  }
  if (due.why === 'NOT_WANTED') return null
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
  onGuide: (plant: Plant) => void
}) {
  const { next, together, shown, season, onSchedule, onSeason, onGuide } = props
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
  const names = numbered(shown.map(plantName))
  const set = (plant: Plant) => kindsFor(plant).some((kind) => plant.follows[kind])
  const guideLabel = (plant: Plant) =>
    !plant.guide
      ? 'Use the care guide'
      : kindsFor(plant).some((kind) => plant.follows[kind] === 'GUIDE')
        ? 'Where these numbers come from'
        : 'See the care guide'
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
          <li key={plant.id} className="wrap-anywhere">
            <div>
              {(shown.length > 1 || together.length > 1) && (
                <span className="block font-semibold">{plantName(plant)}</span>
              )}
              {set(plant) ? (
                kindsFor(plant).map((kind) => {
                  const numbers = plant.schedule[kind]
                  return (
                    plant.follows[kind] && (
                      <span key={kind} className="block text-muted">
                        {numbers
                          ? numberWords(kind, numbers)
                          : `No ${kind === 'WATER' ? 'watering' : 'fertilizer'} date, as you chose.`}
                      </span>
                    )
                  )
                })
              ) : (
                <span className="block text-muted">No schedule yet.</span>
              )}
            </div>
            <div className="flex flex-wrap gap-x-4">
              <Button
                look="quiet"
                aria-label={`${set(plant) ? 'Change' : 'Set'} schedule for ${names[i]}`}
                onClick={() => onSchedule(plant)}
              >
                {set(plant) ? 'Change schedule' : 'Set schedule'}
              </Button>
              {!inWater(plant) && (
                <Button
                  look="quiet"
                  aria-label={`${guideLabel(plant)} for ${names[i]}`}
                  onClick={() => onGuide(plant)}
                >
                  {guideLabel(plant)}
                </Button>
              )}
            </div>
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
type Follow = 'GUIDE' | 'OWN' | 'OFF'

/** One job's number, and what winter does to it. */
function useNumbers(kind: 'WATER' | 'FERTILIZE', plant: Plant) {
  // Someone's own number starts from the guide's.
  const start = plant.schedule[kind]
  const [follow, setFollow] = useState<Follow>(plant.guide ? (plant.follows[kind] ?? 'GUIDE') : 'OWN')
  const [winter, setWinter] = useState<Winter>(
    start?.pausesInWinter ? 'PAUSED' : winterMatters(start) ? 'DIFFERENT' : 'SAME',
  )
  const between = kind === 'WATER' ? 'Days between waterings' : 'Days between fertilizing'
  const own: ReactNode = (
    <>
      <DaysField
        label={between}
        name={kind}
        start={start?.days}
        required={plant.guide !== null || winter !== 'SAME'}
      />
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
  const fields: ReactNode = (
    <>
      {plant.guide && (
        <SelectField
          label={kind === 'WATER' ? 'Watering dates' : 'Fertilizer dates'}
          required
          name={`${kind}-follows`}
          value={follow}
          onChange={(e) => setFollow(e.target.value as Follow)}
        >
          <option value="GUIDE">Follow the care guide</option>
          <option value="OWN">My own number</option>
          <option value="OFF">No date</option>
        </SelectField>
      )}
      {follow === 'OWN' && own}
    </>
  )
  function get(data: FormData): ScheduleNumbers | 'OFF' | null {
    if (follow !== 'OWN') return follow === 'OFF' ? 'OFF' : null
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
  const water = useNumbers('WATER', plant)
  const fertilizer = useNumbers('FERTILIZE', plant)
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
          : plant.guide
            ? `The guide is for ${guide[plant.guide].name}, and never changes them.`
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

export function SeasonForm(props: FormProps & { cancel?: string; saved?: string }) {
  const { everything, onDone, onCancel, cancel, saved } = props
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
    <Form title="When is it winter?" submit="Save setting" cancel={cancel} onSubmit={save} onCancel={onCancel}>
      {saved && <p className="wrap-anywhere">{saved}</p>}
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
export const rowStatus = (
  next: NextCare | null,
  lastWatered: string | undefined,
  plants: Plant[],
) => {
  const last = lastWatered && `Last watered ${lastWatered}`
  const quiet = ['OUTDOORS', 'NOT_WANTED']
  if (!next || (next.water.on === null && quiet.includes(next.water.why))) return last
  const { water, fertilizer } = next
  if (water.on === null) return lastWatered ? `No date yet, last watered ${lastWatered}` : 'No date yet'
  const job = fertilizer ? 'WATER' : 'CHANGE_WATER'
  const status = careStatus(water, job, onTheDay(water, job, plantOf(water, plants)))
  return askOn(water) < today() && lastWatered ? `${status}, last watered ${lastWatered}` : status
}
