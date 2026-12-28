import {
  cuttingDryness,
  findGuide,
  guide,
  guideChecked,
  guideKeys,
  houseplant,
  isGuideKey,
  mediumGuide,
  place,
  type Basis,
  type Container,
  type Due,
  type GardenEntry,
  type GuideEntry,
  type GuideFact,
  type GuideKey,
  type GuideSource,
  type JobKind,
  type Plant,
  type Safety,
} from '@potluck/shared'
import { useState, type ReactNode } from 'react'
import { fitChanges, wouldHelp } from './fit'
import { Sheet } from './Sheet'
import { Button, Fold, SelectField, SheetActions, TextField } from './ui'
import { capital, dayWords, degrees, every, plantName } from './words'

type Dated = Extract<Due, { on: string }>

const leastCertain: Basis[] = ['ESTIMATE', 'WORKED_OUT', 'SOURCE']

/** The guide with days that a plant uses. None for a garden plant's, which has no days. */
export const guideOf = (plant: Plant | undefined) =>
  plant?.guide ? houseplant(plant.guide) : undefined

/** When to water a garden plant, such as "in long dry spells". */
export function gardenWatering(plant: Plant | undefined): string | undefined {
  const entry = plant?.guide && guide[plant.guide]
  return entry && entry.garden ? entry.watering.when : undefined
}

/** Whether what a cutting grows in sets its care, not what kind of plant it is. */
export const isCuttingCare = (plant: Plant) => plant.follows.FERTILIZE === 'MEDIUM'

const cuttingsIn = {
  WATER: 'cuttings in water',
  SOIL: 'cuttings in soil',
  MOSS: 'cuttings in moss',
  PERLITE: 'cuttings in perlite',
  LECA: 'cuttings in LECA',
  OTHER: 'cuttings',
}

/** Whose number a date used, such as "Potluck's estimate for hoya". Nothing if it's their own. */
export function origin(due: Dated, kind: JobKind, plant: Plant | undefined): string {
  const medium = plant?.propagation?.medium
  if ((kind === 'WATER' || kind === 'CHANGE_WATER') && plant?.follows[kind] === 'MEDIUM' && medium) {
    const from = mediumGuide[medium]?.basis === 'SOURCE' ? 'from a source for' : "Potluck's estimate for"
    return `${from} ${cuttingsIn[medium]}`
  }
  const entry = guideOf(plant)
  if (!entry || (kind !== 'WATER' && kind !== 'FERTILIZE') || plant?.follows[kind] !== 'GUIDE') return ''
  const { name, water, winterWater, fertilizer, winterFertilizer } = entry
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
  if (plant && isCuttingCare(plant)) return cuttingDryness.when
  const entry = guideOf(plant)
  if (!entry) return undefined
  const { dryness, winterDryness } = entry
  return ((winterNow && winterDryness) || dryness).when
}

/** How much fertilizer, such as "half". Only with the guide's own days, because it goes with them. */
export const strength = (plant: Plant | undefined) =>
  plant?.follows.FERTILIZE === 'GUIDE' ? guideOf(plant)?.strength?.amount : undefined

const lower = (words: string) => words.charAt(0).toLowerCase() + words.slice(1)

function guideWords(key: GuideKey) {
  const entry: GuideEntry | GardenEntry = guide[key]
  if (entry.garden) {
    const { watering, feeding, limits } = entry
    return [`Water ${watering.when}.`, `Fertilizer: ${lower(feeding.what)}.`, limits]
  }
  const { water, winterWater, fertilizer, winterFertilizer, limits } = entry
  const feeding =
    winterFertilizer.days === null ? 'paused in winter' : `${every(winterFertilizer.days)} in winter`
  return [
    `Water about ${every(water.days)}, ${every(winterWater.days)} in winter.`,
    `Fertilize ${every(fertilizer.days)}, ${feeding}.`,
    limits,
  ]
}

const byName = [...guideKeys].sort((a, b) => guide[a].name.localeCompare(guide[b].name, 'en'))
const groups = [
  { label: 'Houseplants', keys: byName.filter((key) => houseplant(key)) },
  { label: 'Garden plants', keys: byName.filter((key) => !houseplant(key)) },
]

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
        {groups.map(({ label, keys }) => (
          <optgroup key={label} label={label}>
            {keys.map((key) => (
              <option key={key} value={key}>
                {capital(guide[key].name)}
              </option>
            ))}
          </optgroup>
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
  new Intl.ListFormat('en').format([...new Set(sources.map(({ name }) => name))])

const basisOf = ({ basis, sources, note }: GuideFact) =>
  `${basisWords[basis]} ${list(sources)}.${note ? ` ${note}` : ''}`

/** For a row whose value already says it. */
const Origin = ({ fact }: { fact: GuideFact }) => <p className="text-muted">{basisOf(fact)}</p>

export function Value({ fact, children }: { fact: GuideFact; children: ReactNode }) {
  return (
    <li>
      <span className="block font-semibold">{children}</span>
      <span className="block text-muted">{basisOf(fact)}</span>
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

const humidities = {
  DRY: 'Dry air is fine',
  AVERAGE: 'Average',
  HUMID: 'Likes it humid',
}
const safeties = {
  HARMFUL: 'Harmful if eaten',
  IRRITANT: 'Sap can irritate',
  NOT_TOXIC: 'Listed as non-toxic',
  UNKNOWN: 'Unknown if harmful',
} satisfies Record<Safety['is'], string>

/** The ASPCA doesn't allow copying its list, so Potluck only links to it. */
const petList =
  'https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants'

/** "Not toxic" only counts for the plant its source names, and the guide may have been picked by hand. */
function safetyFor(plant: Plant & { guide: GuideKey }, who: 'people' | 'pets'): Safety {
  const safety = place[plant.guide][who]
  if (safety.is !== 'NOT_TOXIC' || !plant.species) return safety
  if (findGuide(plant.species, null) === plant.guide) return safety
  return {
    is: 'UNKNOWN',
    note: `${capital(guide[plant.guide].name)} is listed as non-toxic, but this one is ${plant.species}.`,
  }
}

function SafetyRow({ title, safety, link }: { title: string; safety: Safety; link?: ReactNode }) {
  return (
    <Fold as="h3" title={title} value={safeties[safety.is]}>
      {safety.is === 'UNKNOWN' ? (
        <>
          <p>
            {safety.note ?? "Potluck's sources don't say."} Treat it as harmful until you've checked.
          </p>
          {link}
        </>
      ) : (
        <Origin fact={safety} />
      )}
    </Fold>
  )
}

/** Where it does well and whether it's harmful. The answers show without opening anything. */
function PlaceRows({ plant, garden }: { plant: Plant & { guide: GuideKey }; garden: boolean }) {
  const { light, warmth, coldest, humidity } = place[plant.guide]
  const coldWords = `${garden ? 'Down to' : 'Above'} ${degrees(coldest.f)}`
  return (
    <>
      <Fold as="h3" title="Light" value={light.when}>
        <Origin fact={light} />
      </Fold>
      <Fold as="h3" title={garden ? 'Winter cold' : 'Warmth'} value={coldWords}>
        <ul className="grid gap-3">
          {warmth && <Value fact={warmth}>Likes {degrees(warmth.from, warmth.to)}</Value>}
          <Value fact={coldest}>
            {garden ? 'Lives through winters down' : 'Keep it above'}{' '}
            {garden ? `to ${degrees(coldest.f)}` : degrees(coldest.f)}
          </Value>
        </ul>
      </Fold>
      {humidity && (
        <Fold as="h3" title="Humidity" value={humidities[humidity.level]}>
          <Origin fact={humidity} />
        </Fold>
      )}
      <SafetyRow title="For people" safety={safetyFor(plant, 'people')} />
      <SafetyRow
        title="For cats and dogs"
        safety={safetyFor(plant, 'pets')}
        link={
          <a
            href={petList}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            Look it up at the ASPCA
          </a>
        }
      />
    </>
  )
}

/** The sources of the rows above. */
function placeSources(plant: Plant & { guide: GuideKey }): GuideSource[] {
  const { light, warmth, coldest, humidity, differs = [] } = place[plant.guide]
  const safeties = [safetyFor(plant, 'people'), safetyFor(plant, 'pets')]
  return [
    ...[light, warmth, coldest, humidity].flatMap((fact) => fact?.sources ?? []),
    ...safeties.flatMap((safety) => (safety.is === 'UNKNOWN' ? [] : safety.sources)),
    ...differs,
  ]
}

/** Watering and fertilizer for a garden plant, which has no days. */
const GardenCare = ({ entry: { watering, feeding } }: { entry: GardenEntry }) => (
  <>
    <Fold as="h3" title="Watering" value={capital(watering.when)}>
      <Origin fact={watering} />
    </Fold>
    <Fold as="h3" title="Fertilizer" value={feeding.what}>
      <Origin fact={feeding} />
    </Fold>
  </>
)

/** Says when someone's own choice is used in place of the guide's. */
function OwnChoice({ plant }: { plant: Plant }) {
  const words = { WATER: 'watering', FERTILIZE: 'fertilizer' }
  const unused = (['WATER', 'FERTILIZE'] as const).flatMap((kind) => {
    const follows = plant.follows[kind]
    if (follows === 'OWN') return [`your own ${words[kind]} number`]
    return follows === 'OFF' ? [`no ${words[kind]} date`] : []
  })
  if (unused.length === 0) return null
  return <p>You chose {unused.join(' and ')} for this plant, so the guide's isn't used.</p>
}

/** "About every 10 days, 14 in winter", which is an estimate however it was worked out. */
const aboutEvery = (days: number, winterDays: number | null) =>
  `About ${every(days)}${winterDays && winterDays !== days ? `, ${winterDays} in winter` : ''}`

/** The days for a houseplant in soil, and what its pot changes. */
function PotCare(props: { entry: GuideEntry; plant: Plant; pot: Container | undefined }) {
  const { entry, plant, pot } = props
  const { dryness, winterDryness, water, winterWater, fertilizer, winterFertilizer } = entry
  const changes = fitChanges(plant)
  const now = plant.schedule.WATER
  const add = wouldHelp(pot, [plant])
  const missing = new Intl.ListFormat('en').format(add)

  return (
    <>
      <Fold as="h3" title="Watering" value={aboutEvery(water.days, winterWater.days)}>
        <ul className="grid gap-3">
          <Value fact={dryness}>
            Once {dryness.when}
            {winterDryness && ', while it grows'}
          </Value>
          {winterDryness && <Value fact={winterDryness}>Once {winterDryness.when}, in winter</Value>}
          <Value fact={water}>About {every(water.days)}</Value>
          <Value fact={winterWater}>About {every(winterWater.days)} in winter</Value>
        </ul>
      </Fold>
      {(changes.length > 0 || add.length > 0) && (
        <Fold
          as="h3"
          title="In its pot and spot"
          value={changes.length > 0 && now ? aboutEvery(now.days, now.winterDays) : `Add ${missing}`}
        >
          <div className="grid gap-3">
            {changes.length > 0 && (
              <>
                {plant.fit?.limited && plant.fit.learned === 0 && (
                  <p>Potluck never changes it by more than that.</p>
                )}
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
              <p className="text-muted">For a closer date, edit the pot and add its {missing}.</p>
            )}
          </div>
        </Fold>
      )}
      <Fold
        as="h3"
        title="Fertilizer"
        value={
          winterFertilizer.days === null
            ? `${capital(every(fertilizer.days))}, none in winter`
            : aboutEvery(fertilizer.days, winterFertilizer.days)
        }
      >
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
      </Fold>
    </>
  )
}

const careSources = (entry: GuideEntry | GardenEntry, plant: Plant) =>
  (entry.garden
    ? [entry.watering, entry.feeding]
    : [
        entry.dryness, entry.winterDryness, entry.water, entry.winterWater,
        entry.fertilizer, entry.winterFertilizer, entry.strength, ...fitChanges(plant),
      ]
  ).flatMap((fact) => fact?.sources ?? [])

/** What the guide says about a plant, where each answer came from, and who says otherwise. */
export function GuideSheet(props: {
  plant: Plant & { guide: GuideKey }
  /** The pot it's in, if any. */
  pot: Container | undefined
  onBack: () => void
}) {
  const { plant, pot, onBack } = props
  const entry: GuideEntry | GardenEntry = guide[plant.guide]
  const cutting = isCuttingCare(plant)
  const inWater = plant.placement?.kind === 'WATER' || cutting
  // Its watering and fertilizer advice is for soil.
  const differs = [...(inWater ? [] : entry.differs), ...(place[plant.guide].differs ?? [])]
  const sources = [
    ...placeSources(plant),
    ...(inWater ? [] : careSources(entry, plant)),
    ...differs,
  ]

  return (
    <Sheet title={`Care guide: ${capital(entry.name)}`} onLeave={onBack}>
      {entry.limits && <p>{entry.limits}</p>}
      {inWater && (
        <p>
          {cutting
            ? "It's still growing roots, so the guide's watering and fertilizer advice isn't used until it's potted up."
            : "The guide's watering and fertilizer advice is for soil, so it isn't used here."}
        </p>
      )}
      {!inWater && !entry.garden && <OwnChoice plant={plant} />}
      <div className="-mt-2 divide-y divide-line border-b border-line">
        <PlaceRows plant={plant} garden={entry.garden === true} />
        {!inWater &&
          (entry.garden ? (
            <GardenCare entry={entry} />
          ) : (
            <PotCare entry={entry} plant={plant} pot={pot} />
          ))}
        {differs.length > 0 && (
          <Fold as="h3" title="Others say" value={list(differs)}>
            <ul className="grid gap-3">
              {differs.map(({ url, name, says }) => (
                <li key={`${url} ${says}`}>
                  <span className="block font-semibold">{name}</span>
                  <span className="block text-muted">{says}</span>
                </li>
              ))}
            </ul>
          </Fold>
        )}
        <Fold as="h3" title="Sources" value={unique(sources).length}>
          <Sources of={sources} checked={guideChecked} />
        </Fold>
      </div>
      <SheetActions>
        <Button onClick={onBack}>Back</Button>
      </SheetActions>
    </Sheet>
  )
}
