import type {
  CareEntry,
  CareKind,
  Container,
  ContainerDetail,
  NextCare,
  Photo,
  Placement,
  Plant,
  PlantDetail,
  Problem,
} from '@potluck/shared'
import { useState, type ReactNode } from 'react'
import { api, ApiError, type Everything } from './api'
import { idOf, nameOf, target, type Subject } from './care'
import { CuttingBlock, HowItStarted, isGrowing } from './cuttings'
import { familyWords } from './family'
import { wouldHelp } from './fit'
import type { Saved } from './forms'
import { growthWords } from './Growth'
import { Lived, useLoaded } from './lived'
import { soilNow } from './mixes'
import { useMe, useOwnerWords } from './owners'
import { PoleRow } from './pole'
import { Icon } from './pictures'
import { PhotoStrip } from './photos'
import { ProblemRows } from './Problems'
import { NextUp, Schedules, WhyDates } from './schedule'
import { SafetyFold } from './safety'
import { RoomAir } from './rooms'
import { Sheet } from './Sheet'
import { canCheck, learnedWords } from './soil'
import { Button, Fold, GoRow, SheetActions, wholeRow } from './ui'
import {
  byWords,
  careName,
  dayWords,
  describeContainer,
  lastCare,
  locationWords,
  nameAll,
  numbered,
  pastPlace,
  plantName,
  plantsIn,
  potDetails,
  recentWords,
  stayWords,
  titleOf,
  today,
} from './words'

interface DetailsProps {
  everything: Everything
  onLogCare: () => void
  /** For a job with no date until someone says when it was last done. */
  onPast: (kind: CareKind) => void
  onDone: (saved: Saved) => Promise<void>
  onSchedule: (plant: Plant) => void
  onPoleCare: (pot: Container) => void
  onPoleSchedule: (pot: Container) => void
  onSeason: () => void
  onGuide: (plant: Plant) => void
  onSoil: () => void
  onNewSoil: (pot: Container) => void
  /** Opens the pot where its first missing fact goes. */
  onCloser: (pot: Container) => void
  onWatered: (of: Subject, entry: CareEntry) => void
  onAlready: (of: Subject, entry: CareEntry) => void
  onCorrectCare: OnCorrectCare
  onEdit: () => void
  onClose: () => void
  /** When closing goes back to other details. */
  closeWords?: string
}

const line = 'flex items-center gap-3 wrap-anywhere'
const fewEntries = 5

type OnCorrectCare = (entry: CareEntry) => void

/** The latest of each kind, then the entries themselves. */
function Care(props: {
  care: CareEntry[]
  /** Which pot it was, on a plant's list. */
  where?: (entry: CareEntry) => string | undefined
  onCorrect: OnCorrectCare
}) {
  const { care, where, onCorrect } = props
  const [all, setAll] = useState(false)
  const latest = lastCare(care)
  const labels = numbered(care.map((entry) => `Correct ${careName(entry)}, ${dayWords(entry.on)}`))

  if (care.length === 0) return <p>Nothing logged yet.</p>
  return (
    <>
      {latest.length > 0 && latest.length < care.length && <p className="wrap-anywhere">{latest.join('\u00a0· ')}</p>}
      <ol className="grid gap-3">
        {care.slice(0, all ? undefined : fewEntries).map((entry, i) => (
          <li key={entry.id} className={line}>
            <div className="min-w-0 flex-1">
              <span className="font-semibold">{careName(entry)}</span>
              <span className="block text-muted">
                {[dayWords(entry.on), byWords(entry), entry.amountMl && `${entry.amountMl} ml`, where?.(entry)]
                  .filter(Boolean)
                  .join('\u00a0· ')}
              </span>
              {entry.notes && <span className="block">{entry.notes}</span>}
            </div>
            <Button look="quiet" aria-label={labels[i]} onClick={() => onCorrect(entry)}>
              Correct
            </Button>
          </li>
        ))}
      </ol>
      {!all && care.length > fewEntries && (
        <Button look="quiet" className="justify-self-start" onClick={() => setAll(true)}>
          Show all {care.length}
        </Button>
      )}
    </>
  )
}

/** What's known about a plant, its care, and everywhere it has been. */
export function PlantDetails(
  props: DetailsProps & {
    plant: Plant
    /** Missing when it has no pot. */
    onPot: (() => void) | undefined
    onMove: () => void
    onGrowth: () => void
    onProblem: (problem: Problem) => void
    onAddProblem: () => void
    onCorrect: (history: Placement[], stay: Placement) => void
    onRemove: (detail: PlantDetail) => void
    onPhoto: (photo: Photo) => void
    onPhotoAdded: (photo: Photo) => Promise<void>
    onStage: (saved: Saved) => Promise<void>
    onPotUp: () => void
    /** How it was grown: corrects it, or starts following it. */
    onCutting: () => void
    onStartCutting: () => void
    onEnd: () => void
    onFamily: () => void
    onSafety: () => void
  },
) {
  const { plant, everything } = props
  const state = useLoaded<PlantDetail>(api.plant, plant.id)
  const detail = typeof state === 'object' ? state : undefined
  const { propagation } = plant
  const growing = isGrowing(plant)

  const potId = plant.placement?.container?.id
  function whichPot({ container }: CareEntry) {
    if (!container) return undefined
    if (container.id === plant.placement?.container?.id) return 'Its pot'
    return pastPlace({ kind: 'CONTAINER', container, location: container.location }, plant.id, everything)
      .name
  }

  const pot = everything.containers.find(({ id }) => id === potId)
  const together = pot ? plantsIn(pot.id, everything.plants) : [plant]
  const shared = together.length > 1
  const jar = (pot ?? plant).next?.fertilizer === null
  const ownerWords = useOwnerWords()
  const title = titleOf(plant.id, everything)
  const room = plant.placement?.location

  return (
    <Frame
      {...props}
      name={title.name}
      about={[title.tie, plant.nickname && plant.species, room && locationWords(room), ownerWords([plant])].filter(Boolean).join('\u00a0· ')}
      water={{
        of: pot ? { pot } : { plant },
        words: jar ? 'Fresh water' : shared ? 'Water the pot' : 'Water',
      }}
      next={(pot ?? plant).next}
      pot={pot}
      together={together}
      shown={[plant]}
      forPot={shared}
      action={<Button onClick={props.onMove}>Move</Button>}
      state={state}
      care={detail && <Care care={detail.care} where={whichPot} onCorrect={props.onCorrectCare} />}
      last={detail && lastCare(detail.care)[0]}
      onRemove={detail && (() => props.onRemove(detail))}
      quiet={
        <>
          {!propagation && (
            <Button look="quiet" onClick={props.onCutting}>
              It's a cutting
            </Button>
          )}
          {!growing && (
            <Button look="quiet" onClick={props.onEnd}>
              Died or gone
            </Button>
          )}
        </>
      }
      top={
        <>
          {growing && (
            <CuttingBlock
              plant={plant}
              onStage={props.onStage}
              onPotUp={props.onPotUp}
              onEdit={props.onCutting}
              onEnd={props.onEnd}
            />
          )}
          {detail && (
            <PhotoStrip
              plant={plant}
              photos={detail.photos}
              onOpen={props.onPhoto}
              onAdded={props.onPhotoAdded}
            />
          )}
        </>
      }
    >
      <ProblemRows plant={plant} onProblem={props.onProblem} onAdd={props.onAddProblem} />
      <RoomAir plant={plant} />
      <SafetyFold plant={plant} onAll={props.onSafety} />
      {pot && props.onPot && (
        <GoRow title="Its pot" value={pot.name ?? describeContainer(pot)} onClick={props.onPot} />
      )}
      {plant.growth && (
        <GoRow title="New growth yet?" value={growthWords(plant)} onClick={props.onGrowth} />
      )}
      <GoRow title="Family" value={familyWords(plant, everything)} onClick={props.onFamily} />
      {propagation && !growing && (
        <Fold as="h3" title="How it started" value={dayWords(propagation.startedOn)}>
          <HowItStarted plant={{ ...plant, propagation }} onEdit={props.onCutting} />
        </Fold>
      )}
      {!growing && <GoRow title="Start a cutting" value="" onClick={props.onStartCutting} />}
      {detail && (
        <Lived
          plant={plant}
          history={detail.history}
          everything={everything}
          onCorrect={(stay) => props.onCorrect(detail.history, stay)}
        />
      )}
    </Frame>
  )
}

/** What's known about a pot, its care, and every plant that has lived in it. */
export function PotDetails(
  props: DetailsProps & {
    pot: Everything['containers'][number]
    onAddPlant: () => void
    onTag: () => void
    onPlant: (plant: Plant) => void
    onRemove: (detail: ContainerDetail) => void
  },
) {
  const { pot, everything } = props
  const state = useLoaded<ContainerDetail>(api.container, pot.id)
  const inside = plantsIn(pot.id, everything.plants)
  const title = titleOf(pot.id, everything)
  const names = nameAll(everything)
  const ownerWords = useOwnerWords()
  const detail = typeof state === 'object' ? state : undefined

  return (
    <Frame
      {...props}
      name={title.name}
      about={[title.tie, potDetails(pot, everything.plants)].filter(Boolean).join('\u00a0· ')}
      water={inside.length > 0 && { of: { pot }, words: pot.next?.fertilizer === null ? 'Fresh water' : 'Water' }}
      next={pot.next}
      together={inside}
      shown={inside}
      action={
        <Button
          look={inside.length > 0 ? 'secondary' : 'primary'}
          className={inside.length > 0 ? '' : 'flex-1'}
          onClick={props.onAddPlant}
        >
          Add a plant
        </Button>
      }
      state={state}
      care={detail && <Care care={detail.care} onCorrect={props.onCorrectCare} />}
      last={detail && lastCare(detail.care)[0]}
      onRemove={detail && (() => props.onRemove(detail))}
      top={
        inside.length > 0 && (
          <div>
            <h3 className="text-lg leading-[1.15]">In this pot</h3>
            <ul className="divide-y divide-line">
              {inside.map((plant) => (
                <li key={plant.id} className="relative flex min-h-12 items-center gap-2 py-1.5">
                  <button
                    type="button"
                    aria-label={names.plants.get(plant.id)}
                    className={`min-w-0 flex-1 wrap-anywhere ${wholeRow}`}
                    onClick={() => props.onPlant(plant)}
                  >
                    {plantName(plant)}
                  </button>
                  <span className="text-[0.9375rem] text-muted empty:hidden">{ownerWords([plant])}</span>
                  <Icon of="more" className="size-5 shrink-0 text-muted" />
                </li>
              ))}
            </ul>
          </div>
        )
      }
    >
      <GoRow title="Tag" value="Print or write it" onClick={props.onTag} />
      {detail && (
        <Fold
          as="h3"
          title="Plants that have lived in it"
          value={detail.history.length || 'None yet'}
        >
          <ol className="grid gap-3">
            {detail.history.map((stay) => (
              <li key={stay.id} className={line}>
                <div>
                  <span className="font-semibold">{plantName(stay.plant)}</span>
                  <span className="block text-muted">{stayWords(stay)}</span>
                </div>
              </li>
            ))}
          </ol>
        </Fold>
      )}
    </Frame>
  )
}

/** One tap logs it. A second watering that day is asked about first. */
export function WaterButton(props: {
  /** For when it's the one thing they came for. */
  big?: boolean
  of: Subject
  words: string
  everything: Everything
  onDone: (saved: Saved) => Promise<void>
  onWatered: (of: Subject, entry: CareEntry) => void
  onAlready: (of: Subject, entry: CareEntry) => void
}) {
  const { big, of, words, everything, onDone, onWatered, onAlready } = props
  const me = useMe()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const { lastWatering } = 'pot' in of ? of.pot : of.plant
  // A plant just out of a pot shows that pot's watering, which isn't its own to undo.
  const own = 'pot' in of || !lastWatering?.container
  const watered = own && lastWatering?.on === today() ? lastWatering : undefined

  async function water() {
    setBusy(true)
    setProblem(undefined)
    try {
      await api.logCare({ to: [target(of)], kinds: ['WATER'], on: today() })
      await onDone({ id: idOf(of), message: `${nameOf(of, everything)} watered.` })
    } catch (err) {
      const already = err instanceof ApiError && err.already?.[0]
      if (already) return onAlready(of, already.entry)
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Try again.'
      setProblem(`Not saved. ${message}`)
      setBusy(false)
    }
  }

  return (
    <>
      <Button
        look={watered ? 'secondary' : 'primary'}
        className={big ? 'min-h-16 w-full text-lg' : 'flex-1'}
        disabled={busy}
        onClick={() => (watered ? onWatered(of, watered) : void water())}
      >
        {watered ? 'Watered today' : words}
      </Button>
      {watered && (
        <p className="order-last -mt-1 w-full text-[0.9375rem] text-muted wrap-anywhere">
          {recentWords(watered, me)}
        </p>
      )}
      {problem && (
        <p role="alert" className="order-last w-full font-semibold text-warning">
          {problem}
        </p>
      )}
    </>
  )
}

/** What's next and the two likeliest actions first. The rest is a row each, folded. */
function Frame(props: {
  name: string
  about: string
  everything: Everything
  /** Nothing to water in an empty pot, so `action` takes its place. */
  water: { of: Subject; words: string } | false
  next: NextCare | null
  /** The pot, or the one the plant is in. */
  pot: Container | undefined
  /** Everything in the pot, or just the plant if it has none. */
  together: Plant[]
  /** Whose numbers can be changed here. */
  shown: Plant[]
  forPot?: boolean
  action: ReactNode
  state: object | 'loading' | 'failed'
  care: ReactNode
  /** The latest care, such as "Watered 3 days ago". */
  last: string | undefined
  onDone: (saved: Saved) => Promise<void>
  onWatered: (of: Subject, entry: CareEntry) => void
  onAlready: (of: Subject, entry: CareEntry) => void
  onLogCare: () => void
  onPast: (kind: CareKind) => void
  onSchedule: (plant: Plant) => void
  onPoleCare: (pot: Container) => void
  onPoleSchedule: (pot: Container) => void
  onSeason: () => void
  onGuide: (plant: Plant) => void
  onSoil: () => void
  onNewSoil: (pot: Container) => void
  onCloser: (pot: Container) => void
  onEdit: () => void
  /** Missing until the history is here, because removing says what will be lost. */
  onRemove: (() => void) | undefined
  onClose: () => void
  closeWords?: string
  top?: ReactNode
  /** Beside Remove, for what's rarely needed. */
  quiet?: ReactNode
  children: ReactNode
}) {
  const { state, water, next, pot, together, shown, forPot = false, care } = props
  const add = wouldHelp(pot, together)
  return (
    <Sheet title={props.name} onLeave={props.onClose}>
      {props.about && <p className="-mt-3 wrap-anywhere text-muted">{props.about}</p>}
      {next && (
        <NextUp
          next={next}
          together={together}
          forPot={forPot}
          season={props.everything.season}
          onSeason={props.onSeason}
          onPast={props.onPast}
        />
      )}
      <div className="flex flex-wrap gap-3">
        {water ? <WaterButton {...props} {...water} /> : props.action}
        <Button className="flex-1" onClick={props.onLogCare}>
          {water ? 'Other care' : 'Log care'}
        </Button>
      </div>
      {props.top}
      <div className="divide-y divide-line border-t border-line">
        {pot?.pole && next && (
          <PoleRow
            next={next}
            pole={pot.pole}
            onLog={() => props.onPoleCare(pot)}
            onSchedule={() => props.onPoleSchedule(pot)}
          />
        )}
        {pot && add.length > 0 && (
          <GoRow
            title="Closer dates"
            value={`Add ${new Intl.ListFormat('en').format(add)}`}
            onClick={() => props.onCloser(pot)}
          />
        )}
        {next && <WhyDates next={next} together={together} pole={pot?.pole ?? null} />}
        {next && next.fertilizer && next.water.on !== null && canCheck(next.water, 'WATER', together) && (
          <GoRow
            title="Check the soil"
            value={learnedWords(together.find(({ id }) => next.water.on !== null && id === next.water.plantId))}
            onClick={props.onSoil}
          />
        )}
        {pot && next?.fertilizer && !together.every(isGrowing) && (
          <GoRow title="New soil" value={soilNow(pot)} onClick={() => props.onNewSoil(pot)} />
        )}
        {next && (
          <Schedules
            next={next}
            shown={shown}
            onSchedule={props.onSchedule}
            onGuide={props.onGuide}
          />
        )}
        {care && (
          <Fold as="h3" title="History" value={props.last ?? 'Nothing yet'}>
            <div className="grid gap-3">{care}</div>
          </Fold>
        )}
        {props.children}
      </div>
      {state === 'loading' && <p role="status">Loading…</p>}
      {state === 'failed' && <p role="alert">Couldn't load the history. Close this and try again.</p>}
      <div className="flex flex-wrap gap-x-5">
        {props.quiet}
        <Button look="quiet" disabled={!props.onRemove} onClick={props.onRemove}>
          Remove
        </Button>
      </div>
      <SheetActions>
        <Button onClick={props.onEdit}>Edit</Button>
        {water && props.action}
        <Button className="ml-auto" onClick={props.onClose}>
          {props.closeWords ?? 'Close'}
        </Button>
      </SheetActions>
    </Sheet>
  )
}
