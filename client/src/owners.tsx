import type { Person, Plant } from '@potluck/shared'
import { createContext, useContext, type MouseEventHandler } from 'react'
import { Button, card, SelectField } from './ui'
import { capital } from './words'

interface Household {
  /** Null without sign-in, or until it's known. */
  me: Person | null
  people: Person[]
  /** Asks who's here again. */
  loadPeople: () => Promise<Person[]>
  onRenamed: (me: Person) => void
}

/** Who's here. Set by Account, above the app. */
export const HouseholdContext = createContext<Household>({
  me: null,
  people: [],
  loadPeople: () => Promise.resolve([]),
  onRenamed: () => {},
})

export const useHousehold = () => useContext(HouseholdContext)
export const useMe = () => useHousehold().me

/** Me and the others, or null when there's nobody to share plants with. */
export function useSharing(): { me: Person; people: Person[] } | null {
  const { me, people } = useContext(HouseholdContext)
  return me && people.length > 1 ? { me, people } : null
}

export type Whose = 'ALL' | 'MINE' | 'SHARED'
export const whoseWords = { ALL: 'All', MINE: 'Mine', SHARED: 'Shared' } satisfies Record<Whose, string>

/** Whether a pot's plants, or one plant, belong in a list. A pot is in each of its owners' lists. */
export const belongs = (plants: Plant[], whose: Whose, me: Person) =>
  whose === 'ALL' ||
  plants.some(({ owner }) => (whose === 'MINE' ? owner?.id === me.id : owner === null))

const whoseKey = 'potluck-whose'
/** The list last chosen on this device, because each person has their own phone. */
export function savedWhose(): Whose {
  try {
    const saved = localStorage.getItem(whoseKey)
    return saved === 'MINE' || saved === 'SHARED' ? saved : 'ALL'
  } catch {
    return 'ALL' // Some browsers block storage.
  }
}
export function saveWhose(whose: Whose) {
  try {
    localStorage.setItem(whoseKey, whose)
  } catch {
    // It still works, but isn't remembered.
  }
}

/** "Yours", "Sam's", "Shared", or a list of them for a pot. Empty when there's nobody to share with. */
export function useOwnerWords(): (plants: Plant[]) => string {
  const sharing = useSharing()
  return (plants) => {
    if (!sharing) return ''
    const words = plants.map(({ owner }) =>
      !owner ? 'shared' : owner.id === sharing.me.id ? 'yours' : `${owner.name}'s`,
    )
    return capital(new Intl.ListFormat('en').format(new Set(words)))
  }
}

/** Whose a plant is. Nothing without anyone to share with, and `readOwner` then leaves it alone. */
export function OwnerField({ plant }: { plant?: Plant }) {
  const sharing = useSharing()
  if (!sharing) return null
  const { me, people } = sharing
  return (
    <SelectField label="Owner" name="ownerId" optional={false} defaultValue={plant?.owner?.id ?? ''}>
      <option value="">Shared</option>
      {people.map(({ id, name }) => (
        <option key={id} value={id}>
          {id === me.id ? `${name} (you)` : name}
        </option>
      ))}
    </SelectField>
  )
}

/** Only what changed, so someone who's away for now stays the owner. */
export function readOwner(data: FormData, plant?: Plant): { ownerId?: string | null } {
  const ownerId = String(data.get('ownerId') ?? '') || null
  return data.has('ownerId') && ownerId !== (plant?.owner?.id ?? null) ? { ownerId } : {}
}

/** Under a list of my plants: how to fill it, or change it. */
export const ChooseMine = (props: { none: boolean; onChoose: MouseEventHandler<HTMLElement> }) =>
  props.none ? (
    <div className={`${card} grid justify-items-start gap-3`}>
      <div>
        <h2 className="text-[1.375rem] leading-[1.15]">Which plants are yours?</h2>
        <p className="mt-1 text-muted">Pick them once, and what they need shows up here.</p>
      </div>
      <Button look="primary" onClick={props.onChoose}>
        Choose my plants
      </Button>
    </div>
  ) : (
    <Button look="quiet" className="justify-self-start" onClick={props.onChoose}>
      Change which are mine
    </Button>
  )
