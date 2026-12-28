import { ingredients, mixRecipes, soilChecked, soilMixes, stockOf, type Part, type Recipe, type SoilMix } from '@potluck/shared'
import { useEffect, useId, useRef, useState } from 'react'
import { api, type Everything } from './api'
import { read } from './forms'
import { Sources, Value } from './guide'
import { driesWords, Parts } from './mixes'
import { Sheet } from './Sheet'
import { knowsSoil, missingWords } from './supplies'
import { Button, Fold, Form, SelectField, SheetActions, TextField } from './ui'
import { mixName, mixWords } from './words'

type Step = 'list' | { edit: Recipe | null; from?: SoilMix } | { remove: Recipe }

const potsWords = (count: number) => (count === 1 ? '1 pot has' : `${count} pots have`)

/** Every soil mix, Potluck's and the home's own. */
export function SoilMixes(props: {
  everything: Everything
  reload: () => Promise<unknown>
  onBack: () => void
}) {
  const { everything, reload, onBack } = props
  const { recipes, supplies } = everything
  const [step, setStep] = useState<Step>('list')
  const [done, setDone] = useState('')
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)
  const back = () => setStep('list')
  const potsWith = (id: string) => everything.containers.filter(({ recipe }) => recipe?.id === id).length

  async function finish(message: string) {
    // Already saved, so a list that won't load mustn't look like a failed save.
    await reload().catch(() => {})
    setStep('list')
    // Screen readers only announce a change to something that's already on the page.
    setTimeout(() => setDone(message), 100)
  }
  /** What's out of stock is on the list already, so only what isn't in Supplies at all. */
  function buy(parts: Part[]) {
    const unlisted = parts.filter(({ name }) => stockOf(name, supplies) === null)
    if (!knowsSoil(supplies) || unlisted.length === 0) return null
    const names = new Intl.ListFormat('en').format(unlisted.map(({ name }) => name))
    async function add() {
      setDone('')
      setProblem('')
      setSaving(true)
      try {
        for (const { name } of unlisted) await api.addSupply({ name, kind: 'SOIL', level: 'OUT', notes: null })
        await finish(`${names} added to what to buy, in Supplies.`)
      } catch {
        await reload().catch(() => {})
        setProblem("Couldn't add everything to Supplies. Try again.")
      } finally {
        setSaving(false)
      }
    }
    return (
      <Button className="my-1" disabled={saving} aria-label={`Add to what to buy: ${names}`} onClick={add}>
        Add to what to buy
      </Button>
    )
  }
  function go(next: Step) {
    setDone('')
    setProblem('')
    setStep(next)
  }

  if (step !== 'list' && 'remove' in step) {
    const { id, name } = step.remove
    const pots = potsWith(id)
    return (
      <Form
        key="remove"
        title={`Remove ${name}?`}
        submit="Remove recipe"
        danger
        cancel="Keep it"
        onCancel={back}
        onSubmit={async () => {
          await api.removeRecipe(id)
          await finish(`${name} removed.`)
        }}
      >
        <p>
          This deletes what goes in it.
          {pots > 0 && ` ${potsWords(pots)} it. Their watering dates stay the same, but the recipe's name goes.`}{' '}
          It can't be undone.
        </p>
      </Form>
    )
  }

  if (step !== 'list') {
    const { edit, from } = step
    return (
      <RecipeForm
        key="recipe"
        recipe={edit}
        from={from}
        pots={edit ? potsWith(edit.id) : 0}
        onCancel={back}
        onSaved={(message) => finish(message)}
      />
    )
  }

  const actions = '-ml-2 flex flex-wrap gap-x-5'
  return (
    <Sheet key="mixes" title="Soil mixes" onLeave={onBack}>
      <div className="-mt-3">
        <p className="text-muted">
          To see which one suits a plant and how much to make, open the plant and choose New soil.
        </p>
        <p role="status" className="font-semibold wrap-anywhere">
          {done}
        </p>
        {problem && (
          <p role="alert" className="font-semibold text-warning">
            {problem}
          </p>
        )}
      </div>
      <section aria-labelledby="own-mixes">
        <h3 id="own-mixes" className="text-lg leading-[1.15]">
          Your recipes
        </h3>
        {recipes.length === 0 ? (
          <p className="mt-1 text-muted">None yet. Add one, or start from one of Potluck's below.</p>
        ) : (
          <div className="divide-y divide-line">
            {recipes.map((recipe) => (
              <Fold key={recipe.id} as="h3" title={recipe.name} value={missingWords(recipe.parts, supplies)}>
                <Parts parts={recipe.parts} supplies={supplies} />
                {buy(recipe.parts)}
                {recipe.notes && <p className="wrap-anywhere">{recipe.notes}</p>}
                <p className="text-muted">Dries like {mixName(recipe.mix).toLowerCase()}.</p>
                <div className={actions}>
                  <Button look="quiet" aria-label={`Edit ${recipe.name}`} onClick={() => go({ edit: recipe })}>
                    Edit
                  </Button>
                  <Button look="quiet" aria-label={`Remove ${recipe.name}`} onClick={() => go({ remove: recipe })}>
                    Remove
                  </Button>
                </div>
              </Fold>
            ))}
          </div>
        )}
      </section>
      <section aria-labelledby="potluck-mixes">
        <h3 id="potluck-mixes" className="text-lg leading-[1.15]">
          Potluck's recipes
        </h3>
        <div className="divide-y divide-line">
          {soilMixes.map((mix) => (
            <Fold key={mix} as="h3" title={mixName(mix)} value={driesWords(mix)}>
              <Parts parts={mixRecipes[mix].parts} supplies={supplies} />
              {buy(mixRecipes[mix].parts)}
              <ul className="mt-1">
                <Value fact={mixRecipes[mix]}>Where this comes from</Value>
              </ul>
              <Button
                look="quiet"
                aria-label={`Make your own version of ${mixName(mix).toLowerCase()}`}
                onClick={() => go({ edit: null, from: mix })}
              >
                Make your own version
              </Button>
            </Fold>
          ))}
          <Fold as="h3" title="Sources">
            <Sources of={soilMixes.flatMap((mix) => mixRecipes[mix].sources)} checked={soilChecked} />
          </Fold>
        </div>
      </section>
      <SheetActions>
        <Button look="primary" onClick={() => go({ edit: null })}>
          Add a recipe
        </Button>
        <Button className="ml-auto" onClick={onBack}>
          Back
        </Button>
      </SheetActions>
    </Sheet>
  )
}

/** Adds a recipe, or changes one. */
function RecipeForm(props: {
  recipe: Recipe | null
  /** One of Potluck's to start from. */
  from: SoilMix | undefined
  /** How many pots have it. */
  pots: number
  onCancel: () => void
  onSaved: (message: string) => Promise<void>
}) {
  const { recipe, from, pots, onCancel, onSaved } = props
  const start: Partial<Part>[] = recipe?.parts ?? (from ? mixRecipes[from].parts : [{}, {}])
  const [rows, setRows] = useState(() => start.map((part, key) => ({ ...part, key })))
  const options = useId()
  const fields = useRef<HTMLFieldSetElement>(null)
  /** The ingredient to go to once it's there, because the button that was pressed can be gone. */
  const goTo = useRef<number>(undefined)
  useEffect(() => {
    if (goTo.current === undefined) return
    fields.current?.querySelector<HTMLInputElement>(`[name="ingredient-${goTo.current}"]`)?.focus()
    goTo.current = undefined
  }, [rows])

  function add() {
    const key = Math.max(...rows.map((row) => row.key)) + 1
    goTo.current = key
    setRows([...rows, { key }])
  }
  function takeOut(key: number) {
    const at = rows.findIndex((row) => row.key === key)
    goTo.current = (rows[at + 1] ?? rows[at - 1])?.key
    setRows(rows.filter((row) => row.key !== key))
  }

  async function save(data: FormData) {
    const input = {
      name: read(data, 'name') ?? '',
      mix: read(data, 'mix') as SoilMix,
      parts: rows.map(({ key }) => ({
        name: read(data, `ingredient-${key}`) ?? '',
        parts: Number(read(data, `parts-${key}`)),
      })),
      notes: read(data, 'notes'),
    }
    const saved = await (recipe ? api.editRecipe(recipe.id, input) : api.addRecipe(input))
    await onSaved(`${saved.name} ${recipe ? 'updated' : 'added'}.`)
  }

  return (
    <Form
      title={recipe ? `Edit ${recipe.name}` : 'Add a recipe'}
      submit={recipe ? 'Save changes' : 'Add recipe'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <TextField label="Name" name="name" required maxLength={100} defaultValue={recipe?.name} autoComplete="off" />
      <SelectField
        label="Dries like"
        name="mix"
        required
        defaultValue={recipe?.mix ?? from ?? ''}
        hint={
          pots > 0
            ? `Watering dates use this. ${potsWords(pots)} this recipe, so changing it moves their dates.`
            : 'Watering dates use this. Pick the closest.'
        }
      >
        <option value="" disabled>
          Choose…
        </option>
        {soilMixes.map((mix) => (
          <option key={mix} value={mix}>
            {mixWords[mix]}
          </option>
        ))}
      </SelectField>
      <fieldset ref={fields} className="grid gap-3">
        <legend className="font-semibold">What goes in it</legend>
        <p className="text-[0.9375rem] text-muted">
          A part can be any scoop, as long as it's the same one each time.
        </p>
        {rows.map(({ key, name, parts }, i) => (
          <div key={key} className="grid grid-cols-[minmax(0,1fr)_4.5rem] items-end gap-x-3">
            <TextField
              label={`Ingredient ${i + 1}`}
              name={`ingredient-${key}`}
              required
              maxLength={60}
              list={options}
              autoComplete="off"
              defaultValue={name}
            />
            <TextField
              label="Parts"
              aria-label={`Parts of ingredient ${i + 1}`}
              name={`parts-${key}`}
              type="number"
              inputMode="numeric"
              min="1"
              max="100"
              step="1"
              required
              defaultValue={parts ?? 1}
            />
            {rows.length > 1 && (
              <Button
                look="quiet"
                className="justify-self-start"
                aria-label={`Take out ingredient ${i + 1}`}
                onClick={() => takeOut(key)}
              >
                Take out
              </Button>
            )}
          </div>
        ))}
        <datalist id={options}>
          {ingredients.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        {rows.length < 12 && (
          <Button className="justify-self-start" onClick={add}>
            Add an ingredient
          </Button>
        )}
      </fieldset>
      <TextField label="Notes" name="notes" maxLength={1000} defaultValue={recipe?.notes ?? ''} />
    </Form>
  )
}
