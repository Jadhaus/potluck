import {
  lossCauses,
  plantEndings,
  type LossCause,
  type Photo,
  type Plant,
  type PlantDetail,
  type PlantEnding,
  type Problem,
} from '@potluck/shared'
import { useState } from 'react'
import { api, ApiError, type Everything } from './api'
import { HowItStarted, isGrowing } from './cuttings'
import { familyWords } from './family'
import { DayField, read, type FormProps, type Saved } from './forms'
import { Lived, useLoaded } from './lived'
import { causeWords, lossPatterns } from './losses'
import { latestPhoto, PhotoStrip } from './photos'
import { Icon, Plate } from './pictures'
import { ProblemRows } from './Problems'
import { Sheet } from './Sheet'
import { Button, Fold, Form, GoRow, SelectField, SheetActions, TextField, wholeRow } from './ui'
import { dayWords, nameAll, nearDay, plantName, today } from './words'

const endingWords = {
  DIED: 'Died',
  GIVEN_AWAY: 'Given away',
  SOLD: 'Sold',
  LOST: 'Lost',
} satisfies Record<PlantEnding, string>

/** "Died on Jun 20". */
export const endedWords = ({ ended }: Plant) => (ended ? `${endingWords[ended.how]} on ${nearDay(ended.on)}` : '')

/** Says a plant is gone, or corrects that. Nothing about it is deleted. */
export function EndPlant(props: FormProps & { plant: Plant; how?: PlantEnding }) {
  const { plant, everything, onDone, onCancel } = props
  const { ended } = plant
  const [how, setHow] = useState<string>(ended?.how ?? props.how ?? '')
  const name = nameAll(everything).plants.get(plant.id) ?? plantName(plant)

  async function save(data: FormData) {
    await api.endPlant(plant.id, {
      how: read(data, 'how') as PlantEnding,
      on: read(data, 'on') ?? '',
      cause: read(data, 'cause') as LossCause | null,
      notes: read(data, 'notes'),
    })
    await onDone({
      id: plant.placement?.container?.id,
      message: ended ? `${plantName(plant)} updated.` : `${plantName(plant)} is in Past plants now.`,
      removed: true,
    })
  }

  return (
    <Form
      title={`What happened to ${name}?`}
      submit={ended ? 'Save changes' : 'Save'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <SelectField label="What happened" name="how" required value={how} onChange={(e) => setHow(e.target.value)}>
        <option value="" disabled>
          Choose…
        </option>
        {plantEndings.map((how) => (
          <option key={how} value={how}>
            {how === 'DIED' && isGrowing(plant) ? "It didn't make it" : endingWords[how]}
          </option>
        ))}
      </SelectField>
      <DayField label="Day" start={ended?.on} />
      {how === 'DIED' && (
        <SelectField label="Likely cause" name="cause" defaultValue={ended?.cause ?? ''}>
          <option value="">Not sure</option>
          {lossCauses.map((cause) => (
            <option key={cause} value={cause}>
              {causeWords[cause]}
            </option>
          ))}
        </SelectField>
      )}
      <TextField label="Notes" name="notes" maxLength={1000} defaultValue={ended?.notes ?? ''} />
      {!ended && (
        <p className="text-muted">
          It leaves your lists and dates. Its photos and history stay in Past plants, and you can
          bring it back.
        </p>
      )}
    </Form>
  )
}

/** Every plant that's gone, latest first. */
export function PastPlants(props: { everything: Everything; onPlant: (plant: Plant) => void; onClose: () => void }) {
  const { everything, onPlant, onClose } = props
  return (
    <Sheet title="Past plants" onLeave={onClose}>
      {lossPatterns(everything.past, today()).map(({ cause, words, tip }) => (
        <div key={cause} className="rounded-control bg-soft px-3 py-2.5">
          <p className="font-semibold">{words}</p>
          {tip && <p>{tip}</p>}
        </div>
      ))}
      <ul className="divide-y divide-line">
        {everything.past.map((plant) => (
          <li key={plant.id} className="relative flex items-center gap-3 py-2.5">
            <Plate of="plant" id={plant.id} photo={latestPhoto([plant])} />
            <div className="min-w-0 flex-1 wrap-anywhere">
              <button
                type="button"
                className={`font-display text-lg leading-[1.2] font-bold ${wholeRow}`}
                onClick={() => onPlant(plant)}
              >
                {plantName(plant)}
              </button>
              <p className="text-[0.9375rem] text-muted">
                {[endedWords(plant), plant.ended?.cause && `Likely ${causeWords[plant.ended.cause].toLowerCase()}`]
                  .filter(Boolean)
                  .join('\u00a0· ')}
              </p>
            </div>
            <Icon of="more" className="size-5 shrink-0 text-muted" />
          </li>
        ))}
      </ul>
      <SheetActions>
        <Button className="ml-auto" onClick={onClose}>
          Close
        </Button>
      </SheetActions>
    </Sheet>
  )
}

/** What Potluck still knows about a plant that's gone. */
export function PastPlant(props: {
  plant: Plant
  everything: Everything
  onDone: (saved: Saved) => Promise<void>
  onEdit: () => void
  onCutting: () => void
  onFamily: () => void
  onProblem: (problem: Problem) => void
  onPhoto: (photo: Photo) => void
  onPhotoAdded: (photo: Photo) => Promise<void>
  onClose: () => void
  closeWords?: string
}) {
  const { plant, everything, onDone, onEdit, onCutting, onFamily, onPhoto, onPhotoAdded, onClose } = props
  const state = useLoaded<PlantDetail>(api.plant, plant.id)
  const detail = typeof state === 'object' ? state : undefined
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const { propagation, ended } = plant

  async function bringBack() {
    setBusy(true)
    setProblem(undefined)
    try {
      await api.bringPlantBack(plant.id)
      await onDone({ id: plant.id, message: `${plantName(plant)} is back.` })
    } catch (err) {
      setProblem(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
      setBusy(false)
    }
  }

  return (
    <Sheet title={plantName(plant)} onLeave={onClose}>
      <p className="-mt-3 text-muted wrap-anywhere">
        {[plant.nickname && plant.species, ended && `${endingWords[ended.how]} on ${dayWords(ended.on)}`]
          .filter(Boolean)
          .join('\u00a0· ')}
      </p>
      {ended?.cause && <p>Likely cause: {causeWords[ended.cause].toLowerCase()}</p>}
      {ended?.notes && <p className="wrap-anywhere">{ended.notes}</p>}
      {detail && <PhotoStrip plant={plant} photos={detail.photos} onOpen={onPhoto} onAdded={onPhotoAdded} />}
      <div className="divide-y divide-line border-t border-line">
        <ProblemRows plant={plant} onProblem={props.onProblem} />
        <GoRow title="Family" value={familyWords(plant, everything)} onClick={onFamily} />
        {propagation && (
          <Fold as="h3" title="How it started" value={dayWords(propagation.startedOn)}>
            <HowItStarted plant={{ ...plant, propagation }} onEdit={onCutting} />
          </Fold>
        )}
        {detail && <Lived plant={plant} history={detail.history} everything={everything} />}
      </div>
      {state === 'loading' && <p role="status">Loading…</p>}
      {state === 'failed' && <p role="alert">Couldn't load the history. Close this and try again.</p>}
      <Button look="quiet" className="justify-self-start" disabled={busy} onClick={() => void bringBack()}>
        It's still here, bring it back
      </Button>
      {problem && (
        <p role="alert" className="font-semibold text-warning">
          {problem}
        </p>
      )}
      <SheetActions>
        <Button onClick={onEdit}>Edit</Button>
        <Button className="ml-auto" onClick={onClose}>
          {props.closeWords ?? 'Close'}
        </Button>
      </SheetActions>
    </Sheet>
  )
}
