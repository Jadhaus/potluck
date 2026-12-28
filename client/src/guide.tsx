import {
  findGuide,
  guide,
  guideChecked,
  guideKeys,
  isGuideKey,
  type Basis,
  type Container,
  type Due,
  type GuideFact,
  type GuideKey,
  type GuideSource,
  type JobKind,
  type Plant,
} from '@potluck/shared'
import { useState, type ReactNode } from 'react'
import { fitChanges, missingFacts } from './fit'
import { Sheet } from './Sheet'
import { Button, SelectField, SheetActions, TextField } from './ui'
import { capital, dayWords, every, plantName } from './words'

type Dated = Extract<Due, { on: string }>

const leastCertain: Basis[] = ['ESTIMATE', 'WORKED_OUT', 'SOURCE']

/** Whose number a date used, such as "Potluck's estimate for hoya". Nothing if it's their own. */
export function origin(due: Dated, kind: JobKind, plant: Plant | undefined): string {
  if (!plant?.guide || (kind !== 'WATER' && kind !== 'FERTILIZE') || plant.follows[kind] !== 'GUIDE') return ''
  const { name, water, winterWater, fertilizer, winterFertilizer } = guide[plant.guide]
  const [growing, winter] = kind === 'WATER' ? [water, winterWater] : [fertilizer, winterFertilizer]
  const used =
    winter.days === null || due.season === 'GROWING' || due.season === 'ALL_YEAR'
      ? [growing]
      : due.season === 'WINTER'
        ? [winter]
        : [growing, winter]
  // How much a pot, its soil or its light changes it is always Potluck's estimate.
  if (due.usual) return `Potluck's estimate for ${name}`
  // A date between two numbers is only as good as the weaker one.
  const basis = leastCertain.find((one) => used.some((fact) => fact.basis === one)) ?? 'ESTIMATE'
  const words = {
    SOURCE: 'from a source for',
    WORKED_OUT: 'worked out from a source for',
    ESTIMATE: "Potluck's estimate for",
  }[basis]
  return `${words} ${name}`
}

/** What the soil should be like before watering, such as "the surface is dry". */
export function dryEnough(plant: Plant | undefined, winterNow: boolean): string | undefined {
  if (!plant?.guide) return undefined
  const { dryness, winterDryness } = guide[plant.guide]
  return ((winterNow && winterDryness) || dryness).when
}

/** How much fertilizer, such as "half". Only with the guide's own days, because it goes with them. */
export const strength = (plant: Plant | undefined) =>
  plant?.guide && plant.follows.FERTILIZE === 'GUIDE' ? guide[plant.guide].strength?.amount : undefined

function guideWords(key: GuideKey) {
  const { water, winterWater, fertilizer, winterFertilizer, limits } = guide[key]
  const feeding =
    winterFertilizer.days === null ? 'paused in winter' : `${every(winterFertilizer.days)} in winter`
  return [
    `Water about ${every(water.days)}, ${every(winterWater.days)} in winter.`,
    `Fertilize ${every(fertilizer.days)}, ${feeding}.`,
    limits,
  ]
}

const byName = [...guideKeys].sort((a, b) => guide[a].name.localeCompare(guide[b].name, 'en'))

function GuideSelect(props: {
  value: GuideKey | null
  onChange: (key: GuideKey | null) => void
  required?: boolean
  hint: string | undefined
}) {
  const { value, required, hint, onChange } = props
  return (
    <div>
      <SelectField
        label="Care guide"
        name="guide"
        required={required}
        value={value ?? ''}
        onChange={(e) => onChange(isGuideKey(e.target.value) ? e.target.value : null)}
      >
        <option value="" disabled={required}>
          {required ? 'Choose…' : 'No guide'}
        </option>
        {byName.map((key) => (
          <option key={key} value={key}>
            {capital(guide[key].name)}
          </option>
        ))}
      </SelectField>
      {/* Always here, so a match found while typing is announced. */}
      <div aria-live="polite" className="mt-1 text-[0.9375rem] text-muted empty:hidden">
        {[...(value ? guideWords(value) : []), hint].map((line) => line && <p key={line}>{line}</p>)}
      </div>
    </div>
  )
}

export const readGuide = (data: FormData): GuideKey | null => {
  const key = String(data.get('guide') ?? '')
  return isGuideKey(key) ? key : null
}

/** A plant's names, and the guide they match. It can always be changed, and is never silent. */
export function NameFields({ plant }: { plant?: Plant }) {
  const [nickname, setNickname] = useState(plant?.nickname ?? '')
  const [species, setSpecies] = useState(plant?.species ?? '')
  const [picked, setPicked] = useState<GuideKey | null>()

  const typed = [species.trim() || null, nickname.trim() || null] as const
  const match = findGuide(...typed)
  const saved = plant?.guide ?? null
  const renamed = (typed[0] ?? typed[1]) !== (plant ? (plant.species ?? plant.nickname) : null)
  // A species the guide doesn't know must not keep another plant's numbers.
  const kept = plant && typed[0] !== plant.species ? null : saved
  // Someone who never chose a guide isn't given one just for opening the form.
  const value = picked !== undefined ? picked : renamed ? (match ?? kept) : saved

  let hint: string | undefined
  if (value !== saved && saved) hint = `It used the guide for ${guide[saved].name}.`
  else if (value && renamed && !match && picked === undefined) hint = 'Check it still fits the new name.'
  else if (!value && match) hint = `There's a guide for ${guide[match].name}.`
  else if (!value && typed[0] && !match) hint = 'No guide matches that name. Pick one if it fits, or set your own numbers later.'

  return (
    <>
      <p>Fill in a nickname, a species or both.</p>
      <TextField
        label="Nickname"
        name="nickname"
        optional={false}
        maxLength={100}
        value={nickname}
        onChange={(e) => setNickname(e.target.value)}
      />
      <TextField
        label="Species"
        name="species"
        optional={false}
        maxLength={200}
        value={species}
        onChange={(e) => setSpecies(e.target.value)}
      />
      <GuideSelect value={value} onChange={setPicked} hint={hint} />
    </>
  )
}

/** Picks a guide for a plant that has none, and says what it will and won't change. */
export function GuidePicker({ plant }: { plant: Plant }) {
  const [value, setValue] = useState(findGuide(plant.species, plant.nickname))
  const own = [
    plant.follows.WATER && 'watering',
    plant.follows.FERTILIZE && 'fertilizer',
  ].filter(Boolean)
  const hint = !value
    ? `No guide matches ${plant.species ?? plantName(plant)}. Only pick one if it's that kind of plant.`
    : own.length > 0
      ? `Your own ${own.join(' and ')} choice stays as it is.`
      : undefined
  return (
    <GuideSelect
      required
      value={value}
      onChange={setValue}
      hint={hint}
    />
  )
}

const basisWords = {
  SOURCE: 'From',
  WORKED_OUT: 'Worked out from',
  ESTIMATE: "Potluck's estimate, based on",
} satisfies Record<Basis, string>

const unique = (sources: GuideSource[]) => [
  ...new Map(sources.map((source) => [source.url, source])).values(),
]
const list = (sources: GuideSource[]) =>
  new Intl.ListFormat('en').format(unique(sources).map(({ name }) => name))

export function Value({ fact, children }: { fact: GuideFact; children: ReactNode }) {
  return (
    <li>
      <span className="block font-semibold">{children}</span>
      <span className="block text-muted">
        {basisWords[fact.basis]} {list(fact.sources)}.{fact.note && ` ${fact.note}`}
      </span>
    </li>
  )
}

/** Links to each one, and the day they were last read. */
export const Sources = ({ of, checked }: { of: GuideSource[]; checked: string }) => (
  <>
    <ul>
      {unique(of).map(({ url, name }) => (
        <li key={url}>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            {name}
          </a>
        </li>
      ))}
    </ul>
    <p className="text-muted">Checked {dayWords(checked)}. Links open in a new tab.</p>
  </>
)

const heading = 'text-lg leading-[1.15]'

/** Where each number for a plant came from, and who says otherwise. */
export function GuideSheet(props: {
  plant: Plant & { guide: GuideKey }
  /** The pot it's in, if any. */
  pot: Container | undefined
  onBack: () => void
}) {
  const { plant, pot, onBack } = props
  const entry = guide[plant.guide]
  const { dryness, winterDryness, water, winterWater, fertilizer, winterFertilizer } = entry
  const words = { WATER: 'watering', FERTILIZE: 'fertilizer' }
  const unused = (['WATER', 'FERTILIZE'] as const).flatMap((kind) => {
    const follows = plant.follows[kind]
    if (follows === 'OWN') return [`your own ${words[kind]} number`]
    return follows === 'OFF' ? [`no ${words[kind]} date`] : []
  })
  const changes = fitChanges(plant)
  const now = plant.schedule.WATER
  // Its pot changes nothing outdoors or for someone's own number.
  const add =
    pot && pot.location?.environment !== 'OUTDOOR' && plant.follows.WATER === 'GUIDE'
      ? missingFacts(pot)
      : []
  const facts = [
    dryness, winterDryness, water, winterWater, fertilizer, winterFertilizer, entry.strength,
    ...changes,
  ].flatMap((fact) => fact?.sources ?? [])

  return (
    <Sheet title={`Care guide: ${capital(entry.name)}`} onLeave={onBack}>
      {entry.limits && <p>{entry.limits}</p>}
      {unused.length > 0 && (
        <p>You chose {unused.join(' and ')} for this plant, so the guide's isn't used.</p>
      )}
      <h3 className={heading}>Watering</h3>
      <ul className="grid gap-3">
        <Value fact={dryness}>
          Once {dryness.when}
          {winterDryness && ', while it grows'}
        </Value>
        {winterDryness && <Value fact={winterDryness}>Once {winterDryness.when}, in winter</Value>}
        <Value fact={water}>About {every(water.days)}</Value>
        <Value fact={winterWater}>About {every(winterWater.days)} in winter</Value>
      </ul>
      {(changes.length > 0 || add.length > 0) && (
        <>
          <h3 className={heading}>For its pot and spot</h3>
          {changes.length > 0 && now && (
            <p>
              Watering becomes about {every(now.days)}
              {now.winterDays && `, ${now.winterDays} in winter`}.
              {plant.fit?.limited && plant.fit.learned === 0 && ' Potluck never changes it by more than that.'}
            </p>
          )}
          {changes.length > 0 && (
            <>
              <ul className="divide-y divide-line">
                {changes.map(({ rule, name, change }) => (
                  <li key={rule} className="flex items-baseline justify-between gap-3 py-2">
                    <span className="min-w-0 font-semibold wrap-anywhere">{name}</span>{' '}
                    <span className="shrink-0 text-muted">{change}</span>
                  </li>
                ))}
              </ul>
              <p className="text-muted">
                The amounts are Potluck's estimates. The sources below say what dries faster, but
                not by how much.
              </p>
            </>
          )}
          {add.length > 0 && (
            <p className="text-muted">
              For a closer date, edit the pot and add its{' '}
              {new Intl.ListFormat('en').format(add)}.
            </p>
          )}
        </>
      )}
      <h3 className={heading}>Fertilizer</h3>
      <ul className="grid gap-3">
        <Value fact={fertilizer}>{capital(every(fertilizer.days))}</Value>
        <Value fact={winterFertilizer}>
          {winterFertilizer.days === null
            ? 'None in winter'
            : `${capital(every(winterFertilizer.days))} in winter`}
        </Value>
        {entry.strength ? (
          <Value fact={entry.strength}>{capital(entry.strength.amount)} the amount on the label</Value>
        ) : (
          <li className="text-muted">Its sources don't say how strong. Follow the label.</li>
        )}
      </ul>
      {entry.differs.length > 0 && (
        <>
          <h3 className={heading}>Others say</h3>
          <ul className="grid gap-3">
            {entry.differs.map(({ url, name, says }) => (
              <li key={url}>
                <span className="block font-semibold">{name}</span>
                <span className="block text-muted">{says}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className={heading}>Read the sources</h3>
      <Sources of={[...facts, ...entry.differs]} checked={guideChecked} />
      <SheetActions>
        <Button onClick={onBack}>Back</Button>
      </SheetActions>
    </Sheet>
  )
}
