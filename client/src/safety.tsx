import { safetyOf, type Plant, type Safety, type SafetyFor } from '@potluck/shared'
import type { ReactNode } from 'react'
import type { Everything } from './api'
import { basisOf, Origin } from './guide'
import { latestPhoto } from './photos'
import { Plate } from './pictures'
import { Sheet } from './Sheet'
import { Button, Chip, Chips, Fold, SheetActions, wholeRow } from './ui'
import { locationWords, nameAll, plantName, titleOf } from './words'

const safeties = {
  HARMFUL: 'Harmful if eaten',
  IRRITANT: 'Sap can irritate',
  UNKNOWN: 'Unknown if harmful',
  NOT_TOXIC: 'Listed as non-toxic',
} satisfies Record<Safety['is'], string>

const whoWords = { pets: 'Cats and dogs', people: 'People' } satisfies Record<SafetyFor, string>

/** The ASPCA doesn't allow copying its list, so Potluck only links to it. */
const petList =
  'https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants'

const PetLink = () => (
  <a
    href={petList}
    target="_blank"
    rel="noreferrer"
    className="inline-flex min-h-11 items-center underline underline-offset-4"
  >
    Look it up at the ASPCA
  </a>
)

/** Where an answer came from, or why there isn't one. */
const Why = ({ safety, who }: { safety: Safety; who: SafetyFor }) =>
  safety.is === 'UNKNOWN' ? (
    <>
      <p>{safety.note ?? "Potluck's sources don't say."} Treat it as harmful until you've checked.</p>
      {who === 'pets' && <PetLink />}
    </>
  ) : (
    <Origin fact={safety} />
  )

/** Both answers, for the care guide's sheet. */
export const SafetyRows = ({ plant }: { plant: Plant }) =>
  (['people', 'pets'] as const).map((who) => {
    const safety = safetyOf(plant, who)
    return (
      <Fold key={who} as="h3" title={`For ${whoWords[who].toLowerCase()}`} value={safeties[safety.is]}>
        <Why safety={safety} who={who} />
      </Fold>
    )
  })

/** In a plant's details. The answers show before it's opened, because a warning is never folded away. */
export function SafetyFold({ plant, onAll }: { plant: Plant; onAll: () => void }) {
  const answers = (['pets', 'people'] as const).map((who) => ({ who, safety: safetyOf(plant, who) }))
  const same = answers.every(({ safety }) => safety.is === answers[0]?.safety.is)
  const value: ReactNode =
    same && answers[0]
      ? answers[0].safety.is === 'HARMFUL'
        ? 'Harmful to people, cats and dogs'
        : safeties[answers[0].safety.is]
      : answers.map(({ who, safety }) => (
          <span key={who} className="block">
            {whoWords[who]}: {safeties[safety.is].toLowerCase()}{' '}
          </span>
        ))
  return (
    <Fold as="h3" title="Safety" value={value}>
      <ul className="grid gap-3">
        {answers.map(({ who, safety }) => (
          <li key={who}>
            <span className="block font-semibold">
              {whoWords[who]}: {safeties[safety.is].toLowerCase()}
            </span>
            <Why safety={safety} who={who} />
          </li>
        ))}
      </ul>
      <Button look="quiet" onClick={onAll}>
        See which plants are harmful
      </Button>
    </Fold>
  )
}

const groups = ['HARMFUL', 'IRRITANT', 'UNKNOWN', 'NOT_TOXIC'] as const

/** Every plant by how harmful it is, worst first, with the room so it can be found and moved. */
export function PlantSafety(props: {
  who: SafetyFor
  everything: Everything
  onWho: (who: SafetyFor) => void
  onPlant: (plant: Plant) => void
  onClose: () => void
  closeWords?: string
}) {
  const { who, everything, onWho, onPlant, onClose } = props
  const names = nameAll(everything).plants
  const room = ({ placement }: Plant) =>
    placement?.location ? locationWords(placement.location) : 'No room set'
  const all = everything.plants
    .map((plant) => ({ plant, safety: safetyOf(plant, who), name: titleOf(plant.id, everything).name }))
    .sort((a, b) => room(a.plant).localeCompare(room(b.plant)) || a.name.localeCompare(b.name))

  return (
    <Sheet title="Which plants are harmful?" onLeave={onClose}>
      <Chips label="Harmful to whom">
        {(['pets', 'people'] as const).map((one) => (
          <Chip key={one} pressed={one === who} onClick={() => onWho(one)}>
            {whoWords[one]}
          </Chip>
        ))}
      </Chips>
      <p className="text-muted">
        {who === 'people' && 'This goes for children too. '}
        Treat an unknown plant as harmful until you've checked it.
      </p>
      <div className="divide-y divide-line border-y border-line">
        {groups.map((is) => {
          const found = all.filter(({ safety }) => safety.is === is)
          if (found.length === 0) return null
          return (
            <Fold
              key={`${who} ${is}`}
              as="h3"
              title={safeties[is]}
              value={`${found.length} ${found.length === 1 ? 'plant' : 'plants'}`}
              open={is === 'HARMFUL' || is === 'IRRITANT'}
            >
              {is === 'UNKNOWN' && (
                <>
                  <p>Potluck has no source that says either way.</p>
                  {who === 'pets' && <PetLink />}
                </>
              )}
              <ul className="divide-y divide-line">
                {found.map(({ plant, safety, name }) => (
                  <li key={plant.id} className="relative flex items-center gap-3 py-2.5">
                    <Plate of="plant" id={plant.id} photo={latestPhoto([plant])} />
                    <div className="min-w-0 flex-1 wrap-anywhere">
                      <button
                        type="button"
                        aria-label={names.get(plant.id) ?? plantName(plant)}
                        className={`font-display text-lg leading-[1.2] font-bold ${wholeRow}`}
                        onClick={() => onPlant(plant)}
                      >
                        {name}
                      </button>
                      <p className="text-[0.9375rem]">
                        {[room(plant), plant.nickname && plant.species].filter(Boolean).join('\u00a0· ')}
                      </p>
                      <p className="text-[0.9375rem] text-muted empty:hidden">
                        {safety.is === 'UNKNOWN' ? safety.note : basisOf(safety)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </Fold>
          )
        })}
      </div>
      <SheetActions>
        <Button className="ml-auto" onClick={onClose}>
          {props.closeWords ?? 'Close'}
        </Button>
      </SheetActions>
    </Sheet>
  )
}
