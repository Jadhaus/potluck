import type { Plant } from '@potluck/shared'
import { useState } from 'react'
import { api, ApiError, type Everything } from './api'
import type { Saved } from './forms'
import { Plate } from './pictures'
import { Sheet } from './Sheet'
import { Button, SheetActions } from './ui'
import { every, nameAll, nearDay, today } from './words'

/** What new growth changes for this plant, such as "water every 7 days, not 14" */
function changes({ schedule: { WATER, FERTILIZE } }: Plant): string {
  const water =
    WATER?.winterDays && WATER.winterDays !== WATER.days
      ? `water ${every(WATER.days)}, not ${WATER.winterDays}`
      : ''
  const fertilizer = FERTILIZE?.pausesInWinter
    ? 'fertilizer starts again'
    : FERTILIZE?.winterDays && FERTILIZE.winterDays !== FERTILIZE.days
      ? `fertilizer ${every(FERTILIZE.days)}, not ${FERTILIZE.winterDays}`
      : ''
  return [water, fertilizer].filter(Boolean).join(', and ')
}

/** This year's answer, for its row in the details. */
export function growthWords(plant: Plant): string {
  const answer = plant.growth?.answer
  if (!answer) return 'Not checked'
  return `${answer.growing ? 'Yes' : 'Not yet'}, ${nearDay(answer.on)}`
}

/** One plant after another, or just the one whose details it was opened from. */
export function GrowthSheet(props: {
  everything: Everything
  /** The plants to ask about, and how far along this is. */
  ids: string[]
  at: number
  /** To the next one, or out once there are no more. */
  onNext: () => void
  /** Reloads, then carries on. */
  onDone: (saved: Saved) => Promise<void>
  onClose: () => void
}) {
  const { everything, ids, at, onNext, onDone, onClose } = props
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const plant = everything.plants.find(({ id }) => id === ids[at])
  const several = ids.length > 1
  const last = at + 1 >= ids.length

  if (!plant?.growth) {
    return (
      <Sheet title="Nothing to ask here any more" onLeave={onClose}>
        <SheetActions>
          <Button look="primary" onClick={onNext}>
            {last ? 'Close' : 'Next plant'}
          </Button>
        </SheetActions>
      </Sheet>
    )
  }

  const name = nameAll(everything).plants.get(plant.id) ?? 'This plant'
  const { answer } = plant.growth
  const what = changes(plant)

  async function save(growing: boolean | null) {
    setBusy(true)
    setProblem(undefined)
    try {
      await api.setGrowth(ids[at]!, { on: today(), growing })
      const now =
        growing === null
          ? 'follows the length of the day again'
          : growing
            ? 'winter is over'
            : '2 more weeks of winter'
      await onDone({ id: several ? 'title' : ids[at]!, message: `${name}: ${now}.` })
    } catch (err) {
      setProblem(`Not saved. ${err instanceof ApiError ? err.message : 'Something went wrong. Try again.'}`)
      setBusy(false)
    }
  }

  return (
    <Sheet title="New growth yet?" onLeave={() => !busy && onClose()}>
      {several && (
        <p className="-mt-3 text-muted">
          Plant {at + 1} of {ids.length}. Skip any you haven't looked at.
        </p>
      )}
      <div className="flex items-center gap-3">
        <Plate of="plant" id={plant.id} photo={plant.photo} />
        <div className="min-w-0 flex-1 wrap-anywhere">
          <h3 className="text-lg leading-[1.2]">{name}</h3>
          {plant.placement?.location && (
            <p className="text-[0.9375rem] text-muted">{plant.placement.location.name}</p>
          )}
        </div>
      </div>
      <p>
        Look for new leaves, shoots or buds. New growth means winter is over for this plant.
        {what && ` From then on: ${what}.`}
      </p>
      <div role="group" aria-label={`New growth on ${name}?`} className="grid grid-cols-2 gap-2">
        {[
          { growing: true, label: 'New growth', then: 'Winter is over' },
          { growing: false, label: 'Not yet', then: '2 more weeks' },
        ].map(({ growing, label, then }) => (
          <Button
            key={label}
            className="px-1! py-2 leading-[1.25]"
            disabled={busy}
            onClick={() => void save(growing)}
          >
            {label} <span className="block text-[0.9375rem] font-normal text-muted">{then}</span>
          </Button>
        ))}
      </div>
      {answer && (
        <div>
          <p className="text-muted">
            {answer.growing
              ? `Someone saw new growth on ${nearDay(answer.on)}.`
              : `There was none on ${nearDay(answer.on)}.`}
          </p>
          <Button look="quiet" disabled={busy} onClick={() => void save(null)}>
            Take that back
          </Button>
        </div>
      )}
      <SheetActions>
        {problem && (
          <p role="alert" className="w-full font-semibold text-warning">
            {problem}
          </p>
        )}
        {several && !last && (
          <Button disabled={busy} onClick={onNext}>
            Skip plant
          </Button>
        )}
        <Button className="ml-auto" disabled={busy} onClick={onClose}>
          {several ? 'Stop' : 'Back'}
        </Button>
      </SheetActions>
    </Sheet>
  )
}
