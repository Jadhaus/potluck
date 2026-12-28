import {
  askOn,
  cuttingDryness,
  guide,
  mediumGuide,
  poleJobs,
  propagationChecked,
  type CareEntry,
  type CareKind,
  type Due,
  type JobKind,
  type NextCare,
  type Plant,
  type Pole,
  type PoleJob,
  type ScheduleKind,
  type ScheduleNumbers,
  type Season,
} from '@potluck/shared'
import { useState, type ReactNode } from 'react'
import { api } from './api'
import { fitReason } from './fit'
import { read, type FormProps } from './forms'
import { dryEnough, gardenWatering, guideOf, isCuttingCare, origin, Sources, strength, Value } from './guide'
import { Icon } from './pictures'
import { Button, Fold, Form, GoRow, SelectField, TextField } from './ui'
import {
  agoWords,
  capital,
  careStatus,
  nearDay,
  every,
  nameAll,
  numbered,
  plantName,
  today,
  whenWords,
} from './words'

/** Its water is changed: a plant in water, or a cutting in a jar. */
const inWater = (plant: Plant) => plant.placement?.kind === 'WATER' || plant.next?.fertilizer === null
const kindsFor = (plant: Plant): ScheduleKind[] =>
  inWater(plant) ? ['CHANGE_WATER'] : isCuttingCare(plant) ? ['WATER'] : ['WATER', 'FERTILIZE']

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
  WET_POLE: 'Wet the pole',
  TIE_IN: 'Tie in',
  EXTEND_POLE: 'Extend the pole',
} satisfies Record<JobKind, string>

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
  const from = nearDay(due.last)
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
function whose(due: Extract<Due, { on: string }>, job: JobKind, together: Plant[]): string {
  if (together.length < 2 || due.plantId === null) return ''
  const name = (id: string) => plantName(together.find((plant) => plant.id === id) ?? together[0]!)
  if (due.uncounted.length === 0) {
    // Someone may have wanted no date for the others, so there's nothing to be first of.
    const compared = together.some((plant) => plant.id !== due.plantId && plant.schedule[job as ScheduleKind])
    return ` This is for ${name(due.plantId)}${compared ? ', which needs it first' : ''}.`
  }
  const others = new Intl.ListFormat('en').format(due.uncounted.map(name))
  return ` This is for ${name(due.plantId)}. Not counted, with no date yet: ${others}.`
}

/** What someone chose instead of the usual day. */
function putOff({ postponed }: Extract<Due, { on: string }>): string {
  if (!postponed) return ''
  if (postponed.damp && postponed.until) {
    return ` It was still damp on ${nearDay(postponed.on)}, so check again ${postponed.until > today() ? `on ${nearDay(postponed.until)}` : 'now'}.`
  }
  return postponed.until
    ? ` Put off until ${nearDay(postponed.until)}.`
    : ` It was skipped on ${nearDay(postponed.on)}, so it counts from then.`
}

/** What someone saw at the end of winter, if winter changes this date. */
function grown(due: Extract<Due, { on: string }>, plant: Plant | undefined): string {
  const answer = plant?.growth?.answer
  if (!answer || due.season === 'ALL_YEAR') return ''
  return answer.growing
    ? ` It had new growth on ${nearDay(answer.on)}, so winter is over for it.`
    : ` It had no new growth on ${nearDay(answer.on)}, so it had 2 more weeks of winter.`
}

const plantOf = (due: Due, plants: Plant[]) =>
  due.on === null ? undefined : plants.find(({ id }) => id === due.plantId)

const asPoleJob = (job: JobKind) => poleJobs.find((one) => one === job)

const poleMore = {
  WET_POLE: ' if it feels dry',
  TIE_IN: ' new growth',
  EXTEND_POLE: " if the plant's at the top",
} satisfies Record<PoleJob, string>
export const poleTask = (job: PoleJob) => ({ verb: verbs[job], more: poleMore[job] })

/** What to check or use on the day, from the care guide. */
function onTheDay(due: Extract<Due, { on: string }>, job: JobKind, plant: Plant | undefined) {
  const dry = job === 'WATER' && dryEnough(plant, due.winterNow)
  const amount = job === 'FERTILIZE' && strength(plant)
  return dry ? ` if ${dry}` : amount ? `, at ${amount} strength` : ''
}

/** The instruction in as few words as it takes, such as "Water" and " if dry on top". */
export function taskWords(due: Extract<Due, { on: string }>, job: JobKind, plants: Plant[]) {
  if (due.postponed?.damp) return { verb: 'Check the soil', more: '' }
  const poleJob = asPoleJob(job)
  if (poleJob) return poleTask(poleJob)
  const more = onTheDay(due, job, plantOf(due, plants))
  return {
    verb: verbs[job],
    more: more.replace(/^ if the soil is /, ' if ').replace(/^,/, ''),
  }
}

/** Whose number a pole's job used. Undefined for any other job. */
function poleOrigin(job: JobKind, pole: Pole | null | undefined): string | undefined {
  const poleJob = asPoleJob(job)
  if (!poleJob) return undefined
  return pole?.own.includes(poleJob) ? '' : "Potluck's estimate for moss poles"
}

/** Why it's that day, whose number it is, and whether someone put it off. */
export const whyThen = (
  due: Extract<Due, { on: string }>,
  job: JobKind,
  together: Plant[],
  /** The pot's, for its jobs. */
  pole?: Pole | null,
) =>
  `${reason(due, poleOrigin(job, pole) ?? origin(due, job, plantOf(due, together)))}${grown(due, plantOf(due, together))}${fitReason(due, plantOf(due, together))}${putOff(due)}${whose(due, job, together)}`

const missing = {
  OUTDOORS: '',
  NOT_WANTED: '',
  PAUSED: '',
  NO_NUMBER: 'Set how often first.',
  NEVER_DONE: '',
  NO_SEASON: "Potluck needs to know when it's winter first.",
}

const tiles = {
  WATER: { icon: 'water', look: 'bg-tag-water text-tag-water-ink', log: 'watered' },
  CHANGE_WATER: { icon: 'water', look: 'bg-tag-water text-tag-water-ink', log: 'changed' },
  FERTILIZE: { icon: 'fertilize', look: 'bg-tag-fertilize text-tag-fertilize-ink', log: 'fertilized' },
} as const
const checkTile = { icon: 'check', look: 'bg-tag-check text-tag-check-ink' } as const

/** When one job is next, and what to check or use then. */
function Tile(props: { due: Due; job: ScheduleKind; together: Plant[]; onPast: (kind: CareKind) => void }) {
  const { due, job, together, onPast } = props
  if (due.on === null && due.why === 'NOT_WANTED') return null
  const { log } = tiles[job]
  const isCheck = due.on !== null && due.postponed?.damp
  const { icon, look } = isCheck ? checkTile : tiles[job]
  const paused = due.on !== null && due.paused && askOn(due) > today()
  const when =
    due.on !== null ? whenWords(due) : due.why === 'PAUSED' ? 'Paused for winter' : 'No date yet'
  const more =
    due.on === null
      ? missing[due.why]
      : paused
        ? `Back around ${nearDay(askOn(due))}`
        : capital(taskWords(due, job, together).more.trim())
  return (
    <li className={`flex-1 basis-32 rounded-control p-3 wrap-anywhere ${look}`}>
      <h3 className="flex items-center gap-1.5 font-sans text-[0.9375rem] leading-[1.35] font-semibold">
        <Icon of={icon} className="size-[18px] shrink-0" />
        {isCheck ? 'Check the soil' : verbs[job]}
      </h3>
      <p className="mt-1 text-lg leading-[1.2] font-semibold">{when}</p>
      {more && <p className="mt-1 text-[0.9375rem] leading-[1.35]">{more}</p>}
      {due.on === null && due.why === 'NEVER_DONE' && (
        <button
          type="button"
          className="min-h-11 w-full text-left text-[0.9375rem] leading-[1.35] font-semibold underline underline-offset-4"
          onClick={() => onPast(job === 'CHANGE_WATER' ? 'WATER' : job)}
        >
          Say when it was last {log}
        </button>
      )}
    </li>
  )
}

const jobsOf = ({ water, fertilizer }: NextCare): { job: ScheduleKind; due: Due }[] => [
  { job: fertilizer ? 'WATER' : 'CHANGE_WATER', due: water },
  ...(fertilizer ? [{ job: 'FERTILIZE' as const, due: fertilizer }] : []),
]
/** A moss pole's jobs. None without one, or outdoors. */
export const poleJobsOf = ({ pole }: NextCare) =>
  pole ? poleJobs.map((job) => ({ job, due: pole[job] })) : []
const isOutdoors = ({ water }: NextCare) => water.on === null && water.why === 'OUTDOORS'

/** What's next for a pot or a plant, and anything that needs an answer or care. */
export function NextUp(props: {
  next: NextCare
  /** Everything in the pot, or just the plant if it has none. */
  together: Plant[]
  /** When it's opened from one plant in a shared pot. */
  forPot: boolean
  season: Season | null
  onSeason: () => void
  /** Logs when a job was last done, for one that has no date without it. */
  onPast: (kind: CareKind) => void
}) {
  const { next, together, forPot, season, onSeason, onPast } = props
  if (isOutdoors(next)) {
    const watering = together.length === 1 && gardenWatering(together[0])
    return (
      <p>
        No dates outdoors yet, because Potluck can't see the weather.
        {watering ? ` Water ${watering}.` : !together.some(inWater) && ' Check the soil instead.'}
      </p>
    )
  }
  const clash = (['WATER', 'FERTILIZE'] as const).filter((kind) => clashes(together, kind))
  return (
    <>
      <ul className="flex flex-wrap gap-3 empty:hidden">
        {jobsOf(next).map(({ job, due }) => (
          <Tile key={job} due={due} job={job} together={together} onPast={onPast} />
        ))}
      </ul>
      {forPot && (
        <p className="-mt-2 text-[0.9375rem] text-muted">{next.fertilizer ? 'These dates are for the whole pot.' : 'This is for the whole jar.'}</p>
      )}
      {needsSeason(together) && !season && (
        <Button className="justify-self-start" onClick={onSeason}>
          Set when it's winter
        </Button>
      )}
      {clash.length > 0 && (
        <p>
          <strong className="block">These plants need different care</strong>
          {clash.includes('WATER')
            ? 'Watering follows the one that needs it first. Check the soil before you water, or give them separate pots.'
            : 'Fertilizer follows the one that needs it first, so the others could get too much.'}
        </p>
      )}
    </>
  )
}

/** The reason behind each date. Nothing if there are none. */
export function WhyDates(props: { next: NextCare; together: Plant[]; pole: Pole | null }) {
  const { next, together, pole } = props
  const jobs: { job: JobKind; due: Due }[] = [...jobsOf(next), ...poleJobsOf(next)]
  const dated = jobs.flatMap(({ job, due }) => (due.on === null ? [] : [{ job, due }]))
  if (dated.length === 0) return null
  return (
    <Fold as="h3" title="Why these dates">
      <div className="grid gap-3">
        {dated.map(({ job, due }) => (
          <p key={job} className="wrap-anywhere">
            <span className="block font-semibold">
              {careStatus(due, job, due.postponed?.damp ? '' : onTheDay(due, job, plantOf(due, together)))}
            </span>
            <span className="block text-muted">{whyThen(due, job, together, pole)}</span>
          </p>
        ))}
      </div>
    </Fold>
  )
}

/** The numbers behind the dates, and where to change them. */
export function Schedules(props: {
  next: NextCare
  /** Whose numbers can be changed here. */
  shown: Plant[]
  onSchedule: (plant: Plant) => void
  onGuide: (plant: Plant) => void
}) {
  const { next, shown, onSchedule, onGuide } = props
  if (shown.length === 0) return null
  const names = numbered(shown.map(plantName))
  const set = (plant: Plant) => kindsFor(plant).some((kind) => plant.follows[kind])
  const [only, ...others] = shown
  // In a shared pot, each plant's own details have its guide. In water, only an old choice counts.
  const guideRow = only && others.length === 0 && (only.guide || !(inWater(only) || isCuttingCare(only))) && (
    <GoRow
      title="Care guide"
      value={only.guide ? capital(guide[only.guide].name) : 'Not chosen'}
      onClick={() => onGuide(only)}
    />
  )
  if (isOutdoors(next)) return guideRow
  const water = only && only.schedule[inWater(only) ? 'CHANGE_WATER' : 'WATER']
  const summary =
    others.length > 0
      ? `${shown.length} plants`
      : !only || !set(only)
        ? 'Not set'
        : water
          ? capital(every(water.days)) +
            (water.winterDays && water.winterDays !== water.days ? `, ${water.winterDays} in winter` : '')
          : 'No watering date'
  return (
    <>
      <Fold as="h3" title="Schedule" value={summary} open={next.water.on === null && next.water.why === 'NO_NUMBER'}>
        <ul className="grid gap-3">
          {shown.map((plant, i) => (
            <li key={plant.id} className="wrap-anywhere">
              {others.length > 0 && (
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
              <Button
                look="quiet"
                aria-label={`${set(plant) ? 'Change' : 'Set'} schedule for ${names[i]}`}
                onClick={() => onSchedule(plant)}
              >
                {set(plant) ? 'Change schedule' : 'Set schedule'}
              </Button>
            </li>
          ))}
        </ul>
      </Fold>
      {guideRow}
    </>
  )
}

export const DaysField = (props: { label: string; name: string; start?: number | null; required?: boolean }) => (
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
export const readDays = (data: FormData, name: string) => {
  const days = read(data, name)
  return days === null ? null : Number(days)
}

type Winter = 'SAME' | 'DIFFERENT' | 'PAUSED'
type Follow = 'GUIDE' | 'OWN' | 'OFF'

/** One job's number, and what winter does to it. */
function useNumbers(kind: 'WATER' | 'FERTILIZE', plant: Plant) {
  const byMedium = isCuttingCare(plant) && plant.propagation ? mediumGuide[plant.propagation.medium] : undefined
  const guided = byMedium === undefined ? guideOf(plant) !== undefined : byMedium !== null
  // Someone's own number starts from the guide's.
  const start = plant.schedule[kind]
  const follows = plant.follows[kind]
  const [follow, setFollow] = useState<Follow>(
    guided ? (follows === 'OWN' || follows === 'OFF' ? follows : 'GUIDE') : 'OWN',
  )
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
        required={guided || winter !== 'SAME'}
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
      {guided && (
        <SelectField
          label={kind === 'WATER' ? 'Watering dates' : 'Fertilizer dates'}
          required
          name={`${kind}-follows`}
          value={follow}
          onChange={(e) => setFollow(e.target.value as Follow)}
        >
          <option value="GUIDE">
            {byMedium ? `Potluck's estimate (${every(byMedium.days)})` : 'Follow the care guide'}
          </option>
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
  const medium = isCuttingCare(plant) ? plant.propagation?.medium : undefined
  const byMedium = medium && mediumGuide[medium]

  async function save(data: FormData) {
    const days = readDays(data, 'CHANGE_WATER')
    const saved = await api.setSchedule(
      plant.id,
      inWater(plant)
        ? { CHANGE_WATER: days === null ? null : { days, winterDays: null, pausesInWinter: false } }
        : { WATER: water.get(data), ...(!medium && { FERTILIZE: fertilizer.get(data) }) },
    )
    const result = { id: plant.id, message: `Schedule saved for ${name}.` }
    if (!everything.season && needsSeason([saved])) await onNeedsSeason(result)
    else await onDone(result)
  }

  return (
    <Form title={`Schedule for ${name}`} submit="Save schedule" onSubmit={save} onCancel={onCancel}>
      <p className="text-muted">
        Potluck uses your numbers as they are.{' '}
        {inWater(plant) && byMedium
          ? `Leave it empty for Potluck's: fresh water ${every(byMedium.days)}.`
          : medium && !inWater(plant)
          ? "A cutting gets no fertilizer until it's potted up."
          : inWater(plant)
          ? "Leave it empty if you don't want a date."
          : guideOf(plant)
            ? `The guide is for ${guideOf(plant)?.name}, and never changes them.`
            : "Leave one empty if you don't want a date for it."}
      </p>
      {inWater(plant) ? (
        <DaysField
          label="Days between water changes"
          name="CHANGE_WATER"
          start={plant.follows.CHANGE_WATER === 'MEDIUM' ? null : plant.schedule.CHANGE_WATER?.days}
        />
      ) : (
        <>
          {water.fields}
          {!medium && fertilizer.fields}
        </>
      )}
      {byMedium && (
        <Fold as="h3" title="Where this number comes from">
          <div className="grid gap-3">
            <ul className="grid gap-3">
              <Value fact={byMedium}>{capital(every(byMedium.days))}</Value>
              {!inWater(plant) && <Value fact={cuttingDryness}>Water if {cuttingDryness.when}</Value>}
            </ul>
            <Sources of={byMedium.sources} checked={propagationChecked} />
          </div>
        </Fold>
      )}
    </Form>
  )
}

/** How Potluck knows when it's winter, for its row in Settings. */
export const seasonWords = (season: Season | null) =>
  season
    ? { DAY_LENGTH: 'From day length', GROWING: 'Growing season now', WINTER: 'Winter now' }[season.kind]
    : 'Not set'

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

/** One line for a row in the list. What to check first is in its details. */
export function nextWords(next: NextCare | null, lastWatering: CareEntry | null): string {
  const last = lastWatering ? `Last watered ${agoWords(lastWatering.on)}` : ''
  if (!next) return last
  const { water, fertilizer } = next
  if (water.on !== null) return careStatus(water, fertilizer ? 'WATER' : 'CHANGE_WATER')
  return water.why === 'OUTDOORS' || water.why === 'NOT_WANTED' ? last : 'No date yet'
}
