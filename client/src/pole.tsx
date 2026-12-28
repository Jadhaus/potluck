import {
  poleChecked,
  poleDays,
  poleGuide,
  poleJobs,
  type Container,
  type ContainerInput,
  type Due,
  type NextCare,
  type Pole,
  type PoleJob,
  type PoleMaterial,
} from '@potluck/shared'
import { useState } from 'react'
import { api, ApiError } from './api'
import { read, type FormProps } from './forms'
import { Sources, Value } from './guide'
import { Icon, poleLooks } from './pictures'
import { DaysField, poleJobsOf, poleTask, readDays } from './schedule'
import { Button, Checkbox, Fold, Form, SelectField, TextField } from './ui'
import {
  askOn,
  careStatus,
  dayWords,
  every,
  fromMm,
  nameAll,
  sizeWords,
  today,
  toMm,
  unitWords,
  whenWords,
  type Unit,
} from './words'

const materialWords = {
  MOSS: 'Sphagnum moss',
  COIR: 'Coir (coconut fiber)',
  OTHER: 'Something else',
} satisfies Record<PoleMaterial, string>

/** Whether a pot has a moss pole, and what's known about it. `unit` is the one its width uses. */
export function PoleFields({ pole, unit }: { pole: Pole | null; unit: Unit }) {
  const [has, setHas] = useState(pole !== null)
  return (
    <>
      <div>
        <Checkbox
          label="Has a moss pole"
          name="mossPole"
          checked={has}
          onChange={(e) => setHas(e.target.checked)}
        />
        {/* Always here, so it's announced when it appears. */}
        <p aria-live="polite" className="text-[0.9375rem] text-muted empty:hidden">
          {pole && !has && "Saving removes the pole and its dates. What you've logged stays."}
        </p>
      </div>
      {has && (
        <>
          <SelectField label="What the pole is covered in" name="poleMaterial" defaultValue={pole?.material ?? ''}>
            <option value="">Not sure</option>
            {Object.entries(materialWords).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
          <TextField
            // A saved height is shown again in the new unit.
            key={unit}
            label={`Pole height, in ${unitWords[unit]}`}
            name="poleHeight"
            type="number"
            inputMode="decimal"
            min="0.5"
            max={unit === 'cm' ? 990 : 390}
            step="any"
            defaultValue={pole?.heightMm ? fromMm(pole.heightMm, unit) : ''}
          />
          <TextField
            label="Day the pole went in"
            name="addedOn"
            type="date"
            max={today()}
            defaultValue={pole?.addedOn ?? ''}
          />
        </>
      )}
    </>
  )
}

/** What PoleFields holds. Null when there's no pole. */
export function readPole(
  data: FormData,
  before: Pole | null,
  unit: Unit,
): NonNullable<ContainerInput['pole']> | null {
  if (!data.has('mossPole')) return null
  const height = read(data, 'poleHeight')
  const known = before?.heightMm ?? null
  // Shown rounded, so an untouched height goes back exactly as it was.
  const untouched = known !== null && height === String(fromMm(known, unit))
  return {
    material: read(data, 'poleMaterial') as PoleMaterial | null,
    heightMm: untouched ? known : height === null ? null : toMm(Number(height), unit),
    addedOn: read(data, 'addedOn'),
  }
}

const noDateWords = {
  OUTDOORS: 'No date outdoors',
  NO_NUMBER: 'No date',
  NEVER_DONE: 'No date yet',
  NO_SEASON: 'No date yet',
  PAUSED: 'Paused for winter',
  NOT_WANTED: 'No date, as you chose',
} satisfies Record<Extract<Due, { on: null }>['why'], string>

/** The pole's own jobs, apart from the pot's tiles. The value says what's next. */
export function PoleRow(props: {
  next: NextCare
  pole: Pole
  onLog: () => void
  onSchedule: () => void
}) {
  const { next, pole, onLog, onSchedule } = props
  const jobs = poleJobsOf(next).filter(({ due }) => due.on !== null || due.why !== 'NO_NUMBER')
  const [first] = jobs
    .flatMap(({ job, due }) => (due.on === null ? [] : [{ job, due }]))
    .sort((a, b) => askOn(a.due).localeCompare(askOn(b.due)))
  const missing = jobs.some(({ due }) => due.on === null && due.why === 'NEVER_DONE')
  const outdoors = next.pole === null
  const facts = [
    pole.material && pole.material !== 'OTHER' && materialWords[pole.material],
    pole.heightMm && `${sizeWords(pole.heightMm)} tall`.replace('-inch', ' inches'),
    pole.addedOn && `Added ${dayWords(pole.addedOn)}`,
  ].filter(Boolean)

  return (
    <Fold
      as="h3"
      title="Moss pole"
      value={first ? careStatus(first.due, first.job) : missing ? 'No dates yet' : 'No dates'}
      open={missing && !first}
    >
      <div className="grid gap-3">
        {facts.length > 0 && <p className="text-muted">{facts.join('\u00a0· ')}</p>}
        {outdoors && <p>No dates outdoors yet, because Potluck can't see the weather.</p>}
        <ul className="grid gap-3">
          {jobs.map(({ job, due }) => {
            const { icon, look } = poleLooks[job]
            const { verb, more } = poleTask(job)
            return (
              <li key={job} className="flex items-start gap-2">
                <span className={`grid size-6 shrink-0 place-items-center rounded-full ${look}`}>
                  <Icon of={icon} className="size-[15px]" />
                </span>
                <p className="min-w-0">
                  <span className="font-semibold">{verb}</span>
                  {more}
                  <span className="block text-muted">
                    {due.on !== null ? whenWords(due) : noDateWords[due.why]}
                  </span>
                </p>
              </li>
            )
          })}
        </ul>
        {missing && (
          <p>To get dates, log each job once, or edit the pot and add the day the pole went in.</p>
        )}
        <div className="flex flex-wrap gap-x-5">
          <Button look="quiet" onClick={onLog}>
            Log pole care
          </Button>
          {!outdoors && (
            <Button look="quiet" onClick={onSchedule}>
              Change pole schedule
            </Button>
          )}
        </div>
      </div>
    </Fold>
  )
}

const fieldWords = {
  WET_POLE: { dates: 'Wetting dates', between: 'Days between wettings' },
  TIE_IN: { dates: 'Tying in dates', between: 'Days between tying in' },
  EXTEND_POLE: { dates: 'Extending dates', between: 'Days between looks at the height' },
} satisfies Record<PoleJob, { dates: string; between: string }>

type Follow = 'POTLUCK' | 'OWN' | 'OFF'

function JobFields({ job, pole }: { job: PoleJob; pole: Pole }) {
  const [follow, setFollow] = useState<Follow>(
    !pole.own.includes(job) ? 'POTLUCK' : pole.days[job] === null ? 'OFF' : 'OWN',
  )
  const usual = poleDays(job, pole.material)
  const { dates, between } = fieldWords[job]
  return (
    <>
      <SelectField
        label={dates}
        required
        name={`${job}-follows`}
        value={follow}
        onChange={(e) => setFollow(e.target.value as Follow)}
      >
        <option value="POTLUCK">
          Potluck's estimate ({usual === null ? 'no date' : every(usual)})
        </option>
        <option value="OWN">My own number</option>
        <option value="OFF">No date</option>
      </SelectField>
      {follow === 'OWN' && (
        <DaysField label={between} name={job} start={pole.days[job]} required />
      )}
    </>
  )
}

/** How often for each of a pole's jobs, and where Potluck's numbers come from. */
export function PoleSchedule(props: FormProps & { pot: Container }) {
  const { pot, everything, onDone, onCancel } = props
  const { pole } = pot
  const name = nameAll(everything).pots.get(pot.id) ?? 'pot'

  async function save(data: FormData) {
    const number = (job: PoleJob) => {
      const follow = read(data, `${job}-follows`)
      if (follow !== 'OWN') return follow === 'OFF' ? ('OFF' as const) : null
      return readDays(data, job)
    }
    if (!pole) throw new ApiError('That pot has no moss pole any more. Reload the page.')
    await api.setPoleSchedule(pot.id, {
      WET_POLE: number('WET_POLE'),
      TIE_IN: number('TIE_IN'),
      EXTEND_POLE: number('EXTEND_POLE'),
    })
    await onDone({ id: pot.id, message: `Pole schedule saved for ${name}.` })
  }

  return (
    <Form title={`Moss pole schedule for ${name}`} submit="Save schedule" onSubmit={save} onCancel={onCancel}>
      <p className="text-muted">Tying in and extending pause in winter.</p>
      {pole && poleJobs.map((job) => <JobFields key={job} job={job} pole={pole} />)}
      <Fold as="h3" title="Where these numbers come from">
        <div className="grid gap-3">
          <ul className="grid gap-3">
            {poleJobs.map((job) => (
              <Value key={job} fact={poleGuide[job]}>
                {fieldWords[job].dates}: {every(poleGuide[job].days)}
              </Value>
            ))}
          </ul>
          <Sources of={poleJobs.flatMap((job) => poleGuide[job].sources)} checked={poleChecked} />
        </div>
      </Fold>
    </Form>
  )
}
