import {
  amountsFor,
  fitRules,
  isRound,
  mixRecipes,
  potMl,
  soilChecked,
  soilMixes,
  stockOf,
  suitedMix,
  type Container,
  type Part,
  type Recipe,
  type SoilMix,
  type SoilReason,
  type SoilSuggestion,
  type Supply,
} from '@potluck/shared'
import { useState, type ReactNode } from 'react'
import { api } from './api'
import { DayField, read, useWidth, type FormProps, type Saved } from './forms'
import { Sources, Value } from './guide'
import { useLoaded } from './lived'
import { Sheet } from './Sheet'
import { knowsSoil, missingWords } from './supplies'
import { Button, Fold, Form, SelectField, SheetActions } from './ui'
import {
  lowerFirst,
  mixName,
  mixWords,
  nameAll,
  plantName,
  savedUnit,
  saveUnit,
  sizeWords,
  volumeWords,
} from './words'

const list = (words: string[]) => new Intl.ListFormat('en').format(words)
const isMix = (value: string): value is SoilMix => soilMixes.some((mix) => mix === value)

/** How a mix moves dates, compared with an ordinary one. */
export function driesWords(mix: SoilMix): string {
  const { times } = fitRules[`MIX_${mix}`]
  if (times === 1) return 'Usual speed'
  return times < 1 ? 'Dries faster' : 'Stays damp longer'
}

/** A mix or a recipe, as the value of a MixField. */
export const mixValue = ({ recipe, soilMix }: Container) => recipe?.id ?? soilMix ?? ''
export function readMix(value: string) {
  if (isMix(value)) return { soilMix: value, recipeId: null }
  return { soilMix: null, recipeId: value || null }
}
const mixOf = (value: string, recipes: Recipe[]): SoilMix | undefined =>
  isMix(value) ? value : recipes.find(({ id }) => id === value)?.mix

/** Picks a kind of mix, or one of the home's own recipes. It's what changes watering dates. */
export function MixField(props: {
  value: string
  recipes: Recipe[]
  hint: string
  onChange: (value: string) => void
}) {
  const { value, recipes, hint, onChange } = props
  const kinds = soilMixes.map((mix) => (
    <option key={mix} value={mix}>
      {mixWords[mix]}
    </option>
  ))
  return (
    <SelectField label="Soil" name="soilMix" hint={hint} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Not sure, or something else</option>
      {recipes.length === 0 ? (
        kinds
      ) : (
        <>
          <optgroup label="Your recipes">
            {recipes.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Kinds of mix">{kinds}</optgroup>
        </>
      )}
    </SelectField>
  )
}

const stockWords = (name: string, supplies: Supply[]) =>
  ({ ENOUGH: '', LOW: 'Running low', OUT: 'None left', NONE: 'Not in your supplies' })[stockOf(name, supplies) ?? 'NONE']

/**
 * Each ingredient with how much of it, in parts until the pot's size is known, and what's missing
 * once supplies are kept.
 */
export function Parts({ parts, ml, supplies }: { parts: Part[]; ml?: number; supplies: Supply[] }) {
  const missing = missingWords(parts, supplies)
  const unit = savedUnit()
  const amounts = ml && amountsFor(parts, ml).map((part) => volumeWords(part.ml, unit, ml))
  return (
    <>
      <ul className="divide-y divide-line">
        {parts.map((part, i) => (
          <li key={part.name} className="flex items-baseline justify-between gap-3 py-2">
            <span className="min-w-0 wrap-anywhere">
              {part.name}
              {knowsSoil(supplies) && (
                <span className="block text-[0.9375rem] text-muted">{stockWords(part.name, supplies)}</span>
              )}
            </span>{' '}
            <span className="shrink-0 font-semibold">
              {amounts ? amounts[i] : `${part.parts} ${part.parts === 1 ? 'part' : 'parts'}`}
            </span>
          </li>
        ))}
      </ul>
      {missing && <p className="py-1 font-semibold">{missing}.</p>}
    </>
  )
}

const reasonWords = {
  STAYS_DAMP: 'this pot stays damp for longer than expected',
  NO_DRAINAGE: 'this pot has no drainage holes',
  WATERED_OFTEN: 'it often gets water before its day',
  DRIES_FAST: 'this pot dries out sooner than expected',
  SMALL_POROUS: 'small terracotta and fabric pots dry out fast',
  WATERED_RARELY: 'it often waits longer than planned for water',
} satisfies Record<SoilReason, string>

function whyWords({ mix, usual, why }: SoilSuggestion, name: string): string {
  const likes = `${name} usually likes ${lowerFirst(mixName(usual))}.`
  if (why.length === 0) return likes
  const faster = fitRules[`MIX_${mix}`].times < fitRules[`MIX_${usual}`].times
  return `${likes} But ${list(why.map((reason) => reasonWords[reason]))}, so one that ${
    faster ? 'dries out faster' : 'holds water for longer'
  } should suit it better.`
}

/** What suits a pot, what to mix and how much, and logging that it's done. */
export function NewSoil(
  props: FormProps & {
    pot: Container
    /** The day it was repotted, if that was just saved. */
    on?: string
    /** Just saved, and still has to be said. */
    saved?: Saved
  },
) {
  const { pot } = props
  const suggestion = useLoaded(api.soilSuggestion, pot.id)
  if (suggestion !== 'loading') {
    return <NewSoilForm {...props} suggestion={suggestion === 'failed' ? undefined : suggestion} />
  }
  return (
    <Sheet title="New soil" onLeave={props.onCancel}>
      <p role="status">Loading…</p>
      <SheetActions>
        <Button onClick={props.onCancel}>{props.saved ? 'Skip' : 'Cancel'}</Button>
      </SheetActions>
    </Sheet>
  )
}

/** The home's own recipe when it has one for that mix, and the one already in the pot first. */
function startWith(pot: Container, suggestion: SoilSuggestion | null | undefined, recipes: Recipe[]): string {
  if (!suggestion) return mixValue(pot)
  const own = recipes.filter(({ mix }) => mix === suggestion.mix)
  return (own.find(({ id }) => id === pot.recipe?.id) ?? own[0])?.id ?? suggestion.mix
}

function NewSoilForm(
  props: Parameters<typeof NewSoil>[0] & {
    /** Null when Potluck doesn't know, and undefined when it couldn't be loaded. */
    suggestion: SoilSuggestion | null | undefined
  },
) {
  const { pot, everything, on, saved, suggestion, onDone, onCancel } = props
  const { recipes, plants } = everything
  const [value, setValue] = useState(() => startWith(pot, suggestion, recipes))
  const width = useWidth(pot.diameterMm)
  const names = nameAll(everything)
  const potName = names.pots.get(pot.id) ?? 'Pot'
  const nameOf = (id: string) => {
    const plant = plants.find((one) => one.id === id)
    return plant ? plantName(plant) : 'It'
  }

  const mix = mixOf(value, recipes)
  const own = recipes.find(({ id }) => id === value)
  const recipe = own ?? (mix && mixRecipes[mix])
  const diameterMm = width.mm()
  const ml = diameterMm && isRound(pot.type) ? potMl({ diameterMm, heightMm: pot.heightMm }) : undefined

  async function save(data: FormData) {
    const updated = await api.changeSoil(pot.id, {
      on: read(data, 'on') ?? '',
      ...readMix(value),
      ...(pot.diameterMm === null && diameterMm && { diameterMm }),
    })
    saveUnit(width.unit)
    const now = own?.name ?? (mix && lowerFirst(mixName(mix)))
    const message = now ? `Its soil is now ${now}.` : 'New soil saved.'
    await onDone(
      saved
        ? { ...saved, message: `${saved.message} ${message}` }
        : { id: updated.id, message: `${potName} has new soil.${now ? ` ${message}` : ''}` },
    )
  }

  return (
    <Form
      title={saved ? 'What soil did it get?' : `New soil for ${potName}`}
      submit="Save new soil"
      cancel={saved && 'Skip'}
      onSubmit={save}
      onCancel={onCancel}
    >
      {saved && <p className="wrap-anywhere">{saved.message}</p>}
      {suggestion ? (
        <div className="grid gap-1">
          <h3 className="text-lg leading-[1.15]">Suggested: {lowerFirst(mixName(suggestion.mix))}</h3>
          <p className="wrap-anywhere">{whyWords(suggestion, nameOf(suggestion.plantId))}</p>
          {suggestion.others.length > 0 && (
            <p className="text-muted wrap-anywhere">
              {list(suggestion.others.map(nameOf))} usually {suggestion.others.length === 1 ? 'likes' : 'like'}{' '}
              something damper. This goes by the one that wants the driest, because wet roots rot.
            </p>
          )}
        </div>
      ) : (
        <p className="text-muted">
          {suggestion === null
            ? "Potluck can't suggest a mix, because nothing in this pot has a care guide that says. Pick any to see what goes in it."
            : "Couldn't load a suggestion. You can still pick a mix."}
        </p>
      )}
      <MixField
        value={value}
        recipes={recipes}
        hint={
          !mix
            ? "Watering dates won't use the soil."
            : mix === 'STANDARD'
              ? 'Dries at the usual speed, so it leaves watering dates as they are.'
              : `${driesWords(mix)} than regular potting mix. Watering dates use this.`
        }
        onChange={setValue}
      />
      {recipe && (
        <div>
          <h3 className="text-lg leading-[1.15]">What to mix</h3>
          <Parts parts={recipe.parts} ml={ml} supplies={everything.supplies} />
          {own?.notes && <p className="wrap-anywhere">{own.notes}</p>}
          <p aria-live="polite" className="mt-1 text-[0.9375rem] text-muted">
            {ml && diameterMm
              ? `Enough to fill ${/^(8|11|18)/.test(sizeWords(diameterMm)) ? 'an' : 'a'} ${sizeWords(diameterMm)} pot, about ${volumeWords(ml, savedUnit())}. You'll need less, because the roots take up room.`
              : !isRound(pot.type)
                ? "Potluck can only work out amounts for round pots."
                : 'Add its width for amounts.'}
          </p>
        </div>
      )}
      {pot.diameterMm === null && isRound(pot.type) && width.fields}
      <DayField label="Day" start={on} />
      <Fold as="h3" title="Where this comes from">
        <Origins suggestion={suggestion} name={suggestion ? nameOf(suggestion.plantId) : ''} everything={props.everything} mix={own ? undefined : mix} />
      </Fold>
      <p className="text-muted">Add your own recipes and what you have at home in Settings.</p>
    </Form>
  )
}

function Origins(props: {
  suggestion: SoilSuggestion | null | undefined
  name: string
  everything: FormProps['everything']
  /** Missing for someone's own recipe. */
  mix: SoilMix | undefined
}): ReactNode {
  const { suggestion, name, everything, mix } = props
  const guide = everything.plants.find(({ id }) => id === suggestion?.plantId)?.guide
  const suits = guide ? suitedMix(guide) : undefined
  const recipe = mix && mixRecipes[mix]
  return (
    <div className="grid gap-3">
      <ul className="grid gap-3">
        {suits && <Value fact={suits}>{`${mixName(suits.mix)} for ${name}`}</Value>}
        {suggestion && suggestion.why.length > 0 && (
          <li>
            <span className="block font-semibold">The change for this pot</span>
            <span className="block text-muted">Potluck's estimate, from what's known about the pot and its care.</span>
          </li>
        )}
        {recipe && <Value fact={recipe}>What goes in it</Value>}
        <li>
          <span className="block font-semibold">How much fills a pot</span>
          <span className="block text-muted">
            Potluck's estimate. It counts on a pot that narrows towards the bottom and is nearly as deep as it's wide.
          </span>
        </li>
      </ul>
      <div>
        <Sources of={[...(suits?.sources ?? []), ...(recipe?.sources ?? [])]} checked={soilChecked} />
      </div>
    </div>
  )
}

/** For its row in the details. */
export const soilNow = ({ recipe, soilMix }: Container) =>
  recipe || soilMix ? `Now ${recipe?.name ?? lowerFirst(mixName(soilMix!))}` : 'See what suits it'

