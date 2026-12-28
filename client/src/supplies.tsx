import {
  ingredients,
  missingFrom,
  type Container,
  type Part,
  type Supply,
  type SupplyKind,
  type SupplyLevel,
} from '@potluck/shared'
import { useEffect, useId, useRef, useState } from 'react'
import { api, ApiError, type Everything } from './api'
import { read } from './forms'
import { Icon } from './pictures'
import { Sheet } from './Sheet'
import { Button, Form, SelectField, SheetActions, TextField } from './ui'
import { nameAll, plantsIn, potFacts } from './words'

const levelWords: Record<SupplyLevel, string> = { ENOUGH: 'Enough', LOW: 'Running low', OUT: 'None left' }
const kindWords: Record<SupplyKind, string> = { SOIL: 'Soil', FERTILIZER: 'Fertilizer', OTHER: 'Other things' }
const toBuy = ({ level }: Supply) => level !== 'ENOUGH'

/** For its row in Settings. */
export function supplyWords(supplies: Supply[]): string {
  const count = supplies.filter(toBuy).length
  if (count > 0) return `${count} to buy`
  return supplies.length > 0 ? 'Enough of everything' : 'None yet'
}

/** Until something for soil is listed, everything would be missing, which says nothing. */
export const knowsSoil = (supplies: Supply[]) => supplies.some(({ kind }) => kind === 'SOIL')

export function missingWords(parts: Part[], supplies: Supply[]): string | undefined {
  if (!knowsSoil(supplies)) return undefined
  const missing = missingFrom(parts, supplies).length
  return missing === 0 ? 'You have everything' : `${missing} missing`
}

export const emptyPots = ({ containers, plants }: Pick<Everything, 'containers' | 'plants'>): Container[] =>
  containers.filter(({ id }) => plantsIn(id, plants).length === 0)

type Step = 'list' | { edit: Supply | null } | { remove: Supply }

/** What's at home for the plants, with what to buy first. */
export function Supplies(props: {
  everything: Everything
  reload: () => Promise<unknown>
  onBack: () => void
}) {
  const { everything, reload, onBack } = props
  const { supplies, plants } = everything
  const [step, setStep] = useState<Step>('list')
  const [done, setDone] = useState('')
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState<string>()
  const said = useRef<HTMLParagraphElement>(null)
  // The button that was pressed moves away with its row, so the focus goes to what happened.
  useEffect(() => {
    if (done) said.current?.focus()
  }, [done])

  async function finish(message: string) {
    // Already saved, so a list that won't load mustn't look like a failed save.
    await reload().catch(() => {})
    setStep('list')
    setProblem('')
    setTimeout(() => setDone(message), 100)
  }
  function go(next: Step) {
    setDone('')
    setProblem('')
    setStep(next)
  }

  async function setLevel({ id, name }: Supply, level: SupplyLevel) {
    setDone('')
    setSaving(id)
    try {
      await api.editSupply(id, { level })
      await finish(level === 'ENOUGH' ? `${name} is stocked up.` : `${name} is on the list to buy.`)
    } catch (err) {
      setProblem(err instanceof ApiError ? err.message : `Couldn't save ${name}. Try again.`)
    } finally {
      setSaving(undefined)
    }
  }

  if (step !== 'list' && 'remove' in step) {
    const { id, name } = step.remove
    return (
      <Form
        key="remove"
        title={`Remove ${name}?`}
        submit="Remove"
        danger
        cancel="Keep it"
        onCancel={() => go('list')}
        onSubmit={async () => {
          await api.removeSupply(id)
          await finish(`${name} removed.`)
        }}
      >
        <p>Recipes that use it will say it's missing. If you've only run out, set it to none left instead.</p>
      </Form>
    )
  }

  if (step !== 'list') {
    return (
      <SupplyForm
        key="supply"
        supply={step.edit}
        onCancel={() => go('list')}
        onRemove={(supply) => go({ remove: supply })}
        onSaved={finish}
      />
    )
  }

  const rows = (of: Supply[]) => (
    <ul className="divide-y divide-line">
      {of.map((supply) => (
        <li key={supply.id} className="flex items-center gap-3 py-1.5">
          <button
            type="button"
            className="flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-control text-left wrap-anywhere"
            onClick={() => go({ edit: supply })}
          >
            <span className="min-w-0">
              <span className="sr-only">Edit </span>
              <span className="font-semibold">{supply.name}</span>{' '}
              {(toBuy(supply) || supply.notes) && (
                <span className="block text-[0.9375rem] text-muted">
                  {[toBuy(supply) && levelWords[supply.level], supply.notes].filter(Boolean).join('\u00a0· ')}
                </span>
              )}
            </span>
            <Icon of="more" className="size-5 shrink-0 text-muted" />
          </button>
          <Button
            look={toBuy(supply) ? 'secondary' : 'quiet'}
            className="shrink-0"
            disabled={saving !== undefined}
            aria-label={toBuy(supply) ? `Got more: ${supply.name}` : `Mark as low: ${supply.name}`}
            onClick={() => setLevel(supply, toBuy(supply) ? 'ENOUGH' : 'LOW')}
          >
            {toBuy(supply) ? 'Got more' : 'Mark as low'}
          </Button>
        </li>
      ))}
    </ul>
  )
  const sections = [
    { title: 'To buy', of: supplies.filter(toBuy) },
    ...(['SOIL', 'FERTILIZER', 'OTHER'] as const).map((kind) => ({
      title: kindWords[kind],
      of: supplies.filter((supply) => supply.kind === kind && !toBuy(supply)),
    })),
  ].filter(({ of }) => of.length > 0)
  const names = nameAll(everything).pots
  const pots = emptyPots(everything)

  return (
    <Sheet key="supplies" title="Supplies" onLeave={onBack}>
      <div className="-mt-3">
        {supplies.length === 0 && (
          <p className="text-muted">
            List the soil ingredients and fertilizer you keep at home. Recipes then say what's missing.
          </p>
        )}
        <p ref={said} tabIndex={-1} role="status" className="font-semibold wrap-anywhere outline-none">
          {done}
        </p>
        {problem && (
          <p role="alert" className="font-semibold text-warning">
            {problem}
          </p>
        )}
      </div>
      {sections.map(({ title, of }) => (
        <section key={title}>
          <h3 className="text-lg leading-[1.15]">{title}</h3>
          {rows(of)}
        </section>
      ))}
      <section>
        <h3 className="text-lg leading-[1.15]">Empty pots</h3>
        {pots.length === 0 ? (
          <p className="mt-1 text-muted">None. Add a pot under Plants, and Move suggests one that fits.</p>
        ) : (
          <ul className="divide-y divide-line">
            {pots.map((pot) => (
              <li key={pot.id} className="py-2 wrap-anywhere">
                <span className="block">{names.get(pot.id)}</span>
                <span className="block text-[0.9375rem] text-muted">{potFacts(pot, plants).join('\u00a0· ')}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <SheetActions>
        <Button look="primary" onClick={() => go({ edit: null })}>
          Add a supply
        </Button>
        <Button className="ml-auto" onClick={onBack}>
          Back
        </Button>
      </SheetActions>
    </Sheet>
  )
}

function SupplyForm(props: {
  supply: Supply | null
  onCancel: () => void
  onRemove: (supply: Supply) => void
  onSaved: (message: string) => Promise<void>
}) {
  const { supply, onCancel, onRemove, onSaved } = props
  const [kind, setKind] = useState<SupplyKind>(supply?.kind ?? 'SOIL')
  const options = useId()

  async function save(data: FormData) {
    const input = {
      name: read(data, 'name') ?? '',
      kind,
      level: read(data, 'level') as SupplyLevel,
      notes: read(data, 'notes'),
    }
    const saved = await (supply ? api.editSupply(supply.id, input) : api.addSupply(input))
    await onSaved(`${saved.name} ${supply ? 'updated' : 'added'}.`)
  }

  return (
    <Form
      title={supply ? `Edit ${supply.name}` : 'Add a supply'}
      submit={supply ? 'Save changes' : 'Add supply'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <SelectField
        label="Kind"
        name="kind"
        required
        value={kind}
        onChange={(e) => setKind(e.target.value as SupplyKind)}
      >
        {Object.entries(kindWords).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Name"
        name="name"
        required
        maxLength={60}
        defaultValue={supply?.name}
        autoComplete="off"
        list={kind === 'SOIL' ? options : undefined}
        hint={kind === 'SOIL' ? 'Use the same name as in your recipes, so they can find it.' : undefined}
      />
      <datalist id={options}>
        {ingredients.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <SelectField label="How much is left" name="level" required defaultValue={supply?.level ?? 'ENOUGH'}>
        {Object.entries(levelWords).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <TextField label="Notes" name="notes" maxLength={1000} defaultValue={supply?.notes ?? ''} />
      {supply && (
        <Button look="quiet" className="justify-self-start" onClick={() => onRemove(supply)}>
          Remove it
        </Button>
      )}
    </Form>
  )
}
