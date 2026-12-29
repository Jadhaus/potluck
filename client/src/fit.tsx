import {
  fitRules,
  learning,
  windowDistances,
  type Container,
  type ContainerInput,
  type Due,
  type FitRule,
  type LightLevel,
  type Plant,
  type Season,
  type SoilMix,
} from '@potluck/shared'
import { useState } from 'react'
import { Checkbox, SelectField, TextField } from './ui'
import { capital, lowerFirst, mixName, savedUnit, sizeWords, windowWords } from './words'

type Light = NonNullable<Container['light']>
type Fitted = Plant & { fit: NonNullable<Plant['fit']> }

const distanceWords = {
  in: { BESIDE: 'Within 3 feet', NEAR: '3 to 5 feet', AWAY: '5 to 10 feet', FAR: 'Over 10 feet' },
  cm: { BESIDE: 'Within 1 m', NEAR: '1 to 1.5 m', AWAY: '1.5 to 3 m', FAR: 'Over 3 m' },
}

const lightWords = {
  DIRECT: 'direct sun',
  BRIGHT: 'bright light',
  MEDIUM: 'medium light',
  LOW: 'low light',
} satisfies Record<LightLevel, string>

const airWords = { AIR_COOL: 'cool room', AIR_WARM: 'warm room', AIR_DRY: 'dry air', AIR_HUMID: 'humid air' }

/** What made the difference, such as "4-inch pot" or "low light". */
function ruleWords(rule: FitRule, plant: Plant): string {
  if (rule.startsWith('SIZE_')) {
    const mm = plant.placement?.container?.diameterMm
    return mm ? `${sizeWords(mm)} pot` : 'pot size'
  }
  if (rule.startsWith('MIX_')) {
    return lowerFirst(mixName(rule.slice(4) as SoilMix))
  }
  if (rule.startsWith('LIGHT_')) return lightWords[rule.slice(6) as LightLevel]
  if (rule in airWords) return airWords[rule as keyof typeof airWords]
  return rule === 'TERRACOTTA' ? 'terracotta' : 'fabric'
}

const list = (words: string[]) => new Intl.ListFormat('en').format(words)
/** Reads as part of a sentence: "Sooner for its 4-inch pot and terracotta, later for its cool room". */
const inSentence = (rule: FitRule, plant: Plant) => {
  const its = rule.startsWith('SIZE_') || rule === 'AIR_COOL' || rule === 'AIR_WARM'
  return `${its ? 'its ' : ''}${ruleWords(rule, plant)}`
}
const isFitted = (plant: Plant | undefined): plant is Fitted => Boolean(plant?.fit)

/** Why it isn't the guide's day, such as " Usually 14 days. Sooner for terracotta, later for low light." */
export function fitReason(due: Extract<Due, { on: string }>, plant: Plant | undefined): string {
  if (!due.usual || !isFitted(plant)) return ''
  const { by, learned } = plant.fit
  const sooner = by.filter(({ times }) => times < 1).map(({ rule }) => inSentence(rule, plant))
  if (learned < 0) sooner.push('drying out fast')
  const later = by.filter(({ times }) => times > 1).map(({ rule }) => inSentence(rule, plant))
  if (learned > 0) later.push('staying damp')
  const both = [
    sooner.length > 0 && `sooner for ${list(sooner)}`,
    later.length > 0 && `later for ${list(later)}`,
  ].filter((words) => typeof words === 'string')
  const why = capital(both.join(', '))
  if (due.usual === due.on) return both.length === 2 ? ` ${why}, so it evens out.` : ''
  const days = Math.round((Date.parse(due.usual) - Date.parse(due.last)) / (24 * 60 * 60 * 1000))
  return ` Usually ${days === 1 ? '1 day' : `${days} days`}. ${why}.`
}

const percent = (times: number) =>
  `${Math.round(Math.abs(times - 1) * 100)}% ${times < 1 ? 'sooner' : 'later'}`

/** Each change with about how much it does, for the care guide sheet. */
export function fitChanges(plant: Plant) {
  if (!isFitted(plant)) return []
  const { by, learned } = plant.fit
  const changes = by.map(({ rule, times }) => ({
    rule: rule as string,
    name: capital(ruleWords(rule, plant)),
    change: percent(times),
    sources: fitRules[rule].sources,
  }))
  if (learned === 0) return changes
  const change = percent(1 + learned * learning.perStep)
  return [...changes, { rule: 'LEARNED', name: 'Your soil checks', change, sources: [] }]
}

/** What someone could add to a pot for a closer date. */
export function missingFacts(pot: Container): string[] {
  return [
    pot.diameterMm === null && 'width',
    pot.material === null && 'material',
    pot.soilMix === null && 'soil',
    pot.light === null && 'light',
  ].filter((fact) => typeof fact === 'string')
}

/** The same, when it would change a date: the care guide sets it, and the pot is indoors. */
export const wouldHelp = (pot: Container | undefined, plants: Plant[]): string[] =>
  pot && pot.location?.environment !== 'OUTDOOR' && plants.some(({ follows }) => follows.WATER === 'GUIDE')
    ? missingFacts(pot)
    : []

/** The window by a pot. Give it a new `key` when the pot moves, because the light stays behind. */
export function WindowFields(props: {
  light: Light | null
  season: Season | null
  /** It was known for the spot the pot is leaving. */
  leftBehind: boolean
}) {
  const { light, season, leftBehind } = props
  const [window, setWindow] = useState<string>(light?.window ?? '')
  const faces = window !== '' && window !== 'NONE'
  const halfUnknown = (window === 'NORTH' || window === 'SOUTH') && season?.kind !== 'DAY_LENGTH'
  return (
    <>
      <div>
        <SelectField
          label="Nearest window faces"
          name="window"
          value={window}
          onChange={(e) => setWindow(e.target.value)}
        >
          <option value="">Not sure</option>
          {Object.entries(windowWords).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        {/* Always here, so it's announced when it appears. */}
        <p aria-live="polite" className="mt-1 text-[0.9375rem] text-muted empty:hidden">
          {leftBehind && window === '' && 'The light was for its old spot. Set it for the new one.'}
          {halfUnknown &&
            'North and south count only once your winter setting is "From the length of the day".'}
        </p>
      </div>
      {faces && (
        <SelectField
          label="Distance from the window"
          name="windowDistance"
          required
          defaultValue={light?.distance ?? ''}
        >
          <option value="" disabled>
            Choose…
          </option>
          {windowDistances.map((value) => (
            <option key={value} value={value}>
              {distanceWords[savedUnit()][value]}
            </option>
          ))}
        </SelectField>
      )}
    </>
  )
}

/** The grow light over a pot. It needs a new `key` just like WindowFields. */
export function GrowLightFields({ light }: { light: Light | null }) {
  const [lamp, setLamp] = useState(Boolean(light?.growLightHours))
  return (
    <>
      <Checkbox
        label="Has a grow light"
        name="growLight"
        checked={lamp}
        onChange={(e) => setLamp(e.target.checked)}
      />
      {lamp && (
        <TextField
          label="Hours a day the grow light is on"
          name="growLightHours"
          type="number"
          inputMode="numeric"
          min="1"
          max="24"
          step="1"
          required
          defaultValue={light?.growLightHours ?? ''}
        />
      )}
    </>
  )
}

/** What both of those hold. Null when nothing was filled in. */
export function readLight(data: FormData): NonNullable<ContainerInput['light']> | null {
  const text = (name: string) => String(data.get(name) ?? '') || null
  const window = text('window') as Light['window']
  const hours = text('growLightHours')
  if (!window && !hours) return null
  return {
    window,
    distance: text('windowDistance') as Light['distance'],
    growLightHours: hours === null ? null : Number(hours),
  }
}
