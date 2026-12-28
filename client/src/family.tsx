import type { Plant } from '@potluck/shared'
import { useState, type ReactNode } from 'react'
import { api, type Everything } from './api'
import { isGrowing, ParentField } from './cuttings'
import type { FormProps } from './forms'
import { endedWords } from './past'
import { latestPhoto } from './photos'
import { Icon, Plate } from './pictures'
import { Sheet } from './Sheet'
import { Button, Form, SheetActions, wholeRow } from './ui'
import { locationWords, nameAll, plantName } from './words'

/** Everyone who's related, here or gone. */
function familyOf(everything: Everything) {
  const all = new Map([...everything.plants, ...everything.past].map((plant) => [plant.id, plant]))
  const parentsOf = (plant: Plant) =>
    plant.parents.flatMap(({ id }) => {
      const parent = all.get(id)
      return parent ? [parent] : []
    })
  const childrenOf = ({ id }: Plant) =>
    [...all.values()]
      .filter(({ parents }) => parents.some((parent) => parent.id === id))
      .sort((a, b) => plantName(a).localeCompare(plantName(b), 'en', { numeric: true }))
  return { parentsOf, childrenOf }
}

/** Everything grown from it, and from those. */
function descendantsOf(plant: Plant, everything: Everything): Plant[] {
  const { childrenOf } = familyOf(everything)
  const found = new Map<string, Plant>()
  const look = (one: Plant) => {
    for (const child of childrenOf(one)) {
      if (found.has(child.id)) continue
      found.set(child.id, child)
      look(child)
    }
  }
  look(plant)
  return [...found.values()]
}

/** For the row that opens it: "From Goldie", "3 grown from it", or both. */
export function familyWords(plant: Plant, everything: Everything): string {
  const from = plant.parents.length > 0 && `From ${plant.parents.map(plantName).join(' and ')}`
  const count = descendantsOf(plant, everything).length
  return [from, count > 0 && `${count} grown from it`].filter(Boolean).join('\u00a0· ') || 'None yet'
}

/** Where a plant came from, and everything that came from it. */
export function Family(props: {
  plant: Plant
  everything: Everything
  onPlant: (plant: Plant) => void
  onEdit: () => void
  onClose: () => void
  closeWords?: string
}) {
  const { plant, everything, onPlant, onEdit, onClose, closeWords = 'Close' } = props
  const { parentsOf, childrenOf } = familyOf(everything)
  const names = nameAll(everything).plants
  const parents = parentsOf(plant)
  const children = childrenOf(plant)

  function facts(one: Plant, beside?: Plant) {
    const other = beside && parentsOf(one).find(({ id }) => id !== beside.id)
    const room = one.placement?.location
    return [
      other && `With ${plantName(other)}`,
      one.ended ? endedWords(one) : isGrowing(one) ? 'Growing roots' : room && locationWords(room),
    ]
      .filter(Boolean)
      .join('\u00a0· ')
  }

  /** `next` goes on up or down. In a family with crosses, someone can come up twice. */
  function branch(plants: Plant[], next: (plant: Plant) => Plant[], seen: Set<string>, beside?: Plant, depth = 0): ReactNode {
    return (
      // Many generations would leave no room for names on a phone.
      <ul className={depth > 0 && depth < 5 ? 'ml-5 border-l-2 border-line pl-3' : ''}>
        {plants.map((one) => {
          const again = seen.has(one.id)
          seen.add(one.id)
          const more = again ? [] : next(one)
          return (
            <li key={one.id}>
              <div className="relative flex items-center gap-3 py-2">
                <Plate of="plant" id={one.id} photo={latestPhoto([one])} />
                <div className="min-w-0 flex-1 wrap-anywhere">
                  <button
                    type="button"
                    className={`font-display text-lg leading-[1.2] font-bold ${wholeRow}`}
                    aria-label={names.get(one.id) ?? plantName(one)}
                    onClick={() => onPlant(one)}
                  >
                    {plantName(one)}
                  </button>
                  <p className="text-[0.9375rem] text-muted">
                    {facts(one, next === childrenOf ? (beside ?? plant) : undefined)}
                  </p>
                </div>
                <Icon of="more" className="size-5 shrink-0 text-muted" />
              </div>
              {more.length > 0 && branch(more, next, seen, one, depth + 1)}
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <Sheet title={`Family of ${plantName(plant)}`} onLeave={onClose}>
      <section aria-labelledby="came-from">
        <h3 id="came-from" className="text-lg leading-[1.15]">
          Grown from
        </h3>
        {parents.length > 0 ? (
          branch(parents, parentsOf, new Set())
        ) : (
          <p className="text-muted">Nothing set.</p>
        )}
        <Button look="quiet" onClick={onEdit}>
          {parents.length > 0 ? 'Change parents' : 'Set its parents'}
        </Button>
      </section>
      <section aria-labelledby="went-to">
        <h3 id="went-to" className="text-lg leading-[1.15]">
          Grown from it
        </h3>
        {children.length > 0 ? (
          branch(children, childrenOf, new Set())
        ) : (
          <p className="text-muted">Nothing yet.</p>
        )}
      </section>
      <SheetActions>
        <Button className="ml-auto" onClick={onClose}>
          {closeWords}
        </Button>
      </SheetActions>
    </Sheet>
  )
}

/** One parent for a cutting or a division, two for a cross. */
export function EditParents({ plant, everything, onDone, onCancel }: FormProps & { plant: Plant }) {
  const [first, setFirst] = useState(plant.parents[0]?.id ?? '')
  const [second, setSecond] = useState(plant.parents[1]?.id ?? '')
  // Nothing can come from itself, or from what was grown from it.
  const younger = [plant, ...descendantsOf(plant, everything)].map(({ id }) => id)
  const field = { everything, none: 'Not known, or not one of mine' }
  return (
    <Form
      title={`Where ${plantName(plant)} came from`}
      submit="Save parents"
      onSubmit={async () => {
        await api.setParents(plant.id, { parentIds: [first, second].filter((id) => id !== '') })
        await onDone({ id: plant.id, message: `Parents of ${plantName(plant)} saved.` })
      }}
      onCancel={onCancel}
    >
      <ParentField
        {...field}
        label="Grown from"
        name="parentId"
        value={first}
        onChange={(id) => {
          setFirst(id)
          if (!id) setSecond('')
        }}
        without={[...younger, second]}
      />
      {first && (
        <ParentField
          {...field}
          label="Second parent, for a cross"
          name="secondParentId"
          value={second}
          onChange={setSecond}
          none="None"
          without={[...younger, first]}
        />
      )}
    </Form>
  )
}
