import { stageOf, type CuttingStage, type Plant } from '@potluck/shared'
import type { MouseEvent, ReactNode } from 'react'
import type { Everything } from './api'
import { growingWords, isGrowing } from './cuttings'
import type { Saved } from './forms'
import type { Panel } from './Panel'
import { endedWords } from './past'
import { latestPhoto } from './photos'
import { Icon, Plate, Sprout } from './pictures'
import { Button, card, Fold, GoRow, wholeRow } from './ui'
import { countTries, workedWords } from './tries'
import { nameAll, nearDay, plantName } from './words'

const stages = [
  { stage: 'READY', title: 'Ready to pot up' },
  { stage: 'ROOTED', title: 'Roots showing' },
  { stage: 'STARTED', title: 'No roots yet' },
] as const satisfies { stage: CuttingStage; title: string }[]

/** Every cutting by how far along it is, then the ones that are done. */
export function Propagation(props: {
  everything: Everything
  saved: Saved | undefined
  open: (event: MouseEvent<HTMLElement>, panel: Panel) => void
}) {
  const { everything, saved, open } = props
  const { plants, past } = everything
  const names = nameAll(everything).plants
  const name = (plant: Plant) => names.get(plant.id) ?? plantName(plant)
  const byName = (a: Plant, b: Plant) => plantName(a).localeCompare(plantName(b), 'en', { numeric: true })
  const growing = plants.filter(isGrowing)
  const unfollowed = plants.filter((plant) => !plant.propagation && plant.placement?.kind === 'WATER').sort(byName)
  const potted = [...plants, ...past]
    .filter((plant) => plant.propagation?.pottedOn)
    .sort((a, b) => b.propagation!.pottedOn!.localeCompare(a.propagation!.pottedOn!))
  const gone = past.filter((plant) => plant.propagation && !plant.propagation.pottedOn)

  const row = (plant: Plant, facts: string, panel: Panel, end?: ReactNode) => (
    <li
      key={plant.id}
      className={`scroll-mt-4 scroll-mb-24 py-2.5 ${saved?.id === plant.id && !saved.removed ? 'just-saved' : ''}`}
    >
      <div className="relative flex items-center gap-3">
        <Plate of="plant" id={plant.id} photo={latestPhoto([plant])} />
        <div className="min-w-0 flex-1 wrap-anywhere">
          <h3 className="text-lg leading-[1.2]">
            <button
              type="button"
              id={plant.id}
              aria-label={name(plant)}
              className={wholeRow}
              onClick={(event) => open(event, panel)}
            >
              {plantName(plant)}
            </button>
          </h3>
          <p className="text-[0.9375rem] text-muted">{facts}</p>
        </div>
        {end ?? <Icon of="more" className="size-5 shrink-0 text-muted" />}
      </div>
    </li>
  )
  const list = 'divide-y divide-line'
  const section = (id: string, title: string, rows: ReactNode[], about?: string) =>
    rows.length > 0 && (
      <section key={id} aria-labelledby={`stage-${id}`} className="grid gap-2">
        <h2 id={`stage-${id}`} className="text-[1.375rem] leading-[1.15]">
          {title}
        </h2>
        {about && <p className="-mt-1 text-muted">{about}</p>}
        <ul className={`${card} ${list} py-0`}>{rows}</ul>
      </section>
    )
  const pastOr = (plant: Plant): Panel => (plant.ended ? { show: 'past-plant', plant } : { show: 'plant', plant })

  return (
    <>
      {growing.length === 0 && (
        <div className="grid justify-items-center gap-2 px-4 py-8 text-center">
          <Sprout />
          <h2 className="mt-4 text-[1.375rem] leading-[1.15]">
            {potted.length + gone.length > 0 ? 'Nothing growing roots now' : 'No cuttings yet'}
          </h2>
          <p className="text-muted">
            Start one from a plant you have, and follow it until it has a pot of its own.
          </p>
        </div>
      )}
      {stages.map(({ stage, title }) =>
        section(
          stage,
          title,
          growing
            .filter(({ propagation }) => stageOf(propagation) === stage)
            // The one that has waited longest first.
            .sort((a, b) => a.propagation.startedOn.localeCompare(b.propagation.startedOn) || byName(a, b))
            .map((plant) => row(plant, growingWords(plant.propagation), { show: 'plant', plant })),
        ),
      )}
      {section(
        'unfollowed',
        'Also in water',
        unfollowed.map((plant) =>
          row(
            plant,
            plant.placement ? `Since ${nearDay(plant.placement.startedOn)}` : '',
            { show: 'plant', plant },
            <Button
              look="quiet"
              className="relative shrink-0"
              aria-label={`Follow ${name(plant)} as a cutting`}
              onClick={(event) => open(event, { show: 'edit-cutting', plant })}
            >
              Follow
            </Button>,
          ),
        ),
        "If one is a cutting, follow it here. It keeps everything it has.",
      )}
      {potted.length + gone.length > 0 && (
        <div className={`${card} ${list} py-0`}>
          <GoRow
            title="What has worked"
            value={workedWords(countTries(everything).all)}
            onClick={(event) => open(event, { show: 'results' })}
          />
          {potted.length > 0 && (
            <Fold as="h2" title="Potted up" value={potted.length}>
              <ul className={list}>
                {potted.map((plant) =>
                  row(plant, `Potted up on ${nearDay(plant.propagation!.pottedOn!)}`, pastOr(plant)),
                )}
              </ul>
            </Fold>
          )}
          {gone.length > 0 && (
            <Fold as="h2" title="Gone before potting up" value={gone.length}>
              <ul className={list}>{gone.map((plant) => row(plant, endedWords(plant), pastOr(plant)))}</ul>
            </Fold>
          )}
        </div>
      )}
    </>
  )
}
