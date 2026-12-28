import type {
  CareEntry,
  CareKind,
  Container,
  ContainerDetail,
  Location,
  Photo,
  Placement,
  Plant,
  PlantDetail,
  SafetyFor,
} from '@potluck/shared'
import type { Everything } from './api'
import { AlreadyDone, CorrectCare, LogCare, RemoveCare, WateredToday, type Subject } from './care'
import { EditCutting, isGrowing, PotUp, StartCuttings, StopFollowing } from './cuttings'
import { PlantDetails, PotDetails } from './Details'
import { EditParents, Family } from './family'
import {
  AddPlant,
  CorrectStay,
  EditPlant,
  LastWatered,
  MoveHere,
  MovePlant,
  PotForm,
  UseGuide,
  type Saved,
} from './forms'
import { GuideSheet } from './guide'
import { JobSheet } from './Job'
import { LogRoom } from './LogRoom'
import { GrowthSheet } from './Growth'
import { MyPlants } from './MyPlants'
import { EndPlant, PastPlant, PastPlants } from './past'
import { NewSoil } from './mixes'
import { ComparePhotos, EditPhoto, Photos, RemovePhoto } from './photos'
import { PoleSchedule } from './pole'
import { CheckNearby, neighbours, ProblemForm, ProblemSheet, RemoveProblem } from './Problems'
import { Results } from './Results'
import { Round, type RoundSoFar } from './Round'
import { needsSeason, ScheduleForm, SeasonForm } from './schedule'
import { RemovePlant, RemovePot, RemoveStay } from './remove'
import { PlantSafety } from './safety'
import { Sheet } from './Sheet'
import { SoilSheet } from './soil'
import { PotTag, ScannedPot } from './tags'
import { Away } from './trip'
import { detailsOf, type Task } from './Today'
import { Button, SheetActions } from './ui'
import { plantName, skipWinter, winterSkipped } from './words'

/** `from` is the details that led to these, so closing them goes back. */
export type Panel = { from?: Panel } & (
  | { show: 'add' }
  /** Leaving either goes to `back`. `run` is for adding one thing after another. */
  | { show: 'add-pot'; startIn?: Location | null; back?: Panel }
  | { show: 'add-cutting'; parentId?: string; back?: Panel }
  | { show: 'add-plant'; potId?: string; back?: Panel; run?: true }
  | { show: 'next'; added: 'pot' | 'plant'; saved: Saved; potId: string | undefined }
  | { show: 'move'; plant: Plant }
  | { show: 'plant'; plant: Plant }
  | { show: 'edit-plant'; plant: Plant }
  /** How it was grown. For a plant that isn't followed as a cutting, saving starts that. */
  | { show: 'edit-cutting' | 'stop-following' | 'pot-up' | 'end-plant'; plant: Plant }
  | { show: 'family' | 'edit-parents'; plant: Plant }
  /** How cuttings turned out. */
  | { show: 'results' }
  /** Every plant by how harmful it is, to people or to cats and dogs. */
  | { show: 'safety'; who: SafetyFor }
  /** Plants that are gone. */
  | { show: 'past-plants' }
  | { show: 'past-plant'; plant: Plant }
  | { show: 'remove-plant'; plant: Plant; detail: PlantDetail }
  | { show: 'correct-stay'; plant: Plant; history: Placement[]; stay: Placement }
  | { show: 'remove-stay'; plant: Plant; history: Placement[]; stay: Placement }
  /** One large, with the rest to choose from. The latest, unless `photoId` says which. */
  | { show: 'photos'; plant: Plant; photoId?: string }
  | { show: 'compare-photos'; plant: Plant; photos: Photo[]; photo: Photo }
  | { show: 'edit-photo' | 'remove-photo'; plant: Plant; photo: Photo }
  | { show: 'pot'; pot: Container }
  /** What scanning a pot's tag opens. The id may be of a pot that's gone. */
  | { show: 'tag'; id: string }
  /** Its tag, to print or write. */
  | { show: 'pot-tag' | 'move-here'; pot: Container; back: Panel }
  /** `closer` starts at what's missing for closer dates, and leads back to `back`. */
  | { show: 'edit-pot'; pot: Container; closer?: true; back?: Panel }
  | { show: 'remove-pot'; pot: Container; detail: ContainerDetail }
  /** `due` is what's due there, from Today. */
  | { show: 'log-room'; room: { roomId: string; due?: string[] } }
  /** From room to room. */
  | { show: 'round'; round: RoundSoFar }
  /** What to do before leaving, and what needs help while they're away. */
  | { show: 'trip' }
  /** Which plants are mine. */
  | { show: 'my-plants' }
  /** What's left to do today for one pot or plant. */
  | { show: 'job'; tasks: [Task, ...Task[]] }
  | { show: 'schedule'; plant: Plant; back: Panel }
  | { show: 'pole-schedule'; pot: Container; back: Panel }
  /** `saved` was just saved, and still has to be said. `then` comes after it. */
  | { show: 'season'; back?: Panel; saved?: Saved; then?: Panel }
  | { show: 'last-watered'; plant: Plant; saved: Saved; then?: Panel }
  | { show: 'guide'; plant: Plant; back: Panel }
  /** A pest or disease, and its treatment. */
  | { show: 'add-problem'; plant: Plant }
  | { show: 'problem' | 'edit-problem' | 'check-nearby' | 'remove-problem'; plantId: string; problemId: string }
  /** Whether each of these has new growth, one at a time. */
  | { show: 'growth'; ids: string[]; at: number; back?: Panel }
  | { show: 'soil'; pot: Container; back: Panel }
  /** Without `back`, `saved` was just saved: a plant was repotted on the day `on`. */
  | { show: 'new-soil'; pot: Container; back?: Panel; saved?: Saved; on?: string }
  /** `past` is a job that needs the day it was last done, which leads back to `back`. */
  | { show: 'log-care'; of: Subject; past?: CareKind; back?: Panel }
  | { show: 'watered' | 'already' | 'correct-care' | 'remove-care'; of: Subject; entry: CareEntry }
)

/** What a plant with a guide still needs before it has a date, one question at a time. */
function firstDate(now: Everything, saved: Saved, then?: Panel, asked = false): Panel | undefined {
  const plant = now.plants.find(({ id }) => id === saved.id)
  if (!plant?.guide || plant.next?.water.on === undefined) return then
  const { water } = plant.next
  if (water.on === null && water.why === 'OUTDOORS') return then
  if (!asked && water.on === null && water.why === 'NEVER_DONE') {
    return { show: 'last-watered', plant, saved, then }
  }
  // A plant in water has one number all year.
  if (!now.season && !winterSkipped() && plant.next.fertilizer && needsSeason([plant])) {
    return { show: 'season', saved, then }
  }
  return then
}

/** After repotting, what soil it got. Not when it joined others, because their soil was there already. */
function afterRepotting(now: Everything, saved: Saved, before: Plant): Panel | undefined {
  const stay = now.plants.find(({ id }) => id === saved.id)?.placement
  const pot = now.containers.find(({ id }) => id === stay?.container?.id)
  if (!stay || !pot || pot.id === before.placement?.container?.id) return undefined
  if (pot.plants.length > 1 || pot.next?.fertilizer === null) return undefined
  return { show: 'new-soil', pot, saved, on: stay.startedOn }
}

/** The one open sheet. Leaving a form that was opened from the details goes back to them. */
export function OpenPanel(props: {
  panel: Panel
  everything: Everything
  go: (next: Panel) => void
  /** Reloads, then opens `next` or shows what was saved. */
  onDone: (saved: Saved, next?: (now: Everything) => Panel | undefined) => Promise<void>
  onShow: (saved: Saved) => void
  /** `seen` is the watering they know about, when they want another. */
  onWater: (of: Subject, seen: CareEntry) => void
  /** Someone else did it first. */
  onAlready: (of: Subject, entry: CareEntry) => void
  onTick: (task: Task) => void
  /** Loads the lists again, and stays open. */
  onReload: () => Promise<unknown>
  onClose: () => void
}) {
  const { panel, everything, go, onDone, onShow, onWater, onAlready, onTick, onReload, onClose } = props
  const { from } = panel
  /** To a step in the same plant's or pot's details, and back. */
  const onward = (next: Panel) => go({ ...next, from })
  /** Between a plant and its pot. */
  const visit = (next: Panel & ({ show: 'plant' } | { show: 'pot' })) => {
    const same =
      from?.show === 'plant'
        ? next.show === 'plant' && from.plant.id === next.plant.id
        : from?.show === 'pot' && next.show === 'pot' && from.pot.id === next.pot.id
    go(from && same ? from : { ...next, from: panel })
  }
  const leaving = from ? { closeWords: 'Back', onClose: () => go(from) } : { onClose }
  const adding = { everything, onDone, onCancel: onClose }
  const changing = {
    everything,
    onDone,
    onCancel: () => {
      const of = 'of' in panel ? panel.of : panel
      if ('plant' in of) onward({ show: of.plant.ended ? 'past-plant' : 'plant', plant: of.plant })
      if ('pot' in of) onward({ show: 'pot', pot: of.pot })
    },
  }

  /** To a plant, whether or not it's still here. One they came through is a step back, not another on. */
  const toRelative = (plant: Plant) => {
    let before = from
    while (before && !((before.show === 'plant' || before.show === 'past-plant') && before.plant.id === plant.id)) {
      before = before.from
    }
    go(before ?? { show: plant.ended ? 'past-plant' : 'plant', plant, from: panel })
  }

  const onRepotted = (plant: Plant) => (saved: Saved) => onDone(saved, (now) => afterRepotting(now, saved, plant))

  const onGuided = (saved: Saved) => onDone(saved, (now) => firstDate(now, saved))

  /** Back to the photos, where the change can be seen. */
  const photoSaved = (of: Plant, message: string, photoId?: string, from?: Panel) =>
    onDone({ id: of.id, message }, (now) => {
      const plant = [...now.plants, ...now.past].find(({ id }) => id === of.id)
      return plant && { show: 'photos', plant, photoId, from }
    })

  switch (panel.show) {
    case 'add':
      return (
        <Sheet title="What do you want to add?" onLeave={onClose}>
          <div className="grid grid-cols-3 gap-3">
            <Button onClick={() => go({ show: 'add-plant', back: panel })}>A plant</Button>
            <Button onClick={() => go({ show: 'add-pot', back: panel })}>A pot</Button>
            <Button onClick={() => go({ show: 'add-cutting', back: panel })}>A cutting</Button>
          </div>
          <SheetActions>
            <Button onClick={onClose}>Cancel</Button>
          </SheetActions>
        </Sheet>
      )
    case 'add-pot': {
      const { startIn, back } = panel
      return (
        <PotForm
          {...adding}
          startIn={startIn}
          onDone={(saved) =>
            onDone(saved, () => ({ show: 'next', added: 'pot', saved, potId: saved.id }))
          }
          onCancel={back ? () => go(back) : onClose}
        />
      )
    }
    case 'add-cutting': {
      const { parentId, back } = panel
      return <StartCuttings {...adding} parentId={parentId} onCancel={back ? () => go(back) : onClose} />
    }
    case 'edit-cutting':
      return (
        <EditCutting
          {...changing}
          plant={panel.plant}
          onStop={() => go({ ...panel, show: 'stop-following' })}
        />
      )
    case 'stop-following':
      return <StopFollowing {...changing} plant={panel.plant} />
    case 'pot-up':
      return <PotUp {...changing} plant={panel.plant} onDone={onRepotted(panel.plant)} />
    case 'end-plant':
      return <EndPlant {...changing} plant={panel.plant} how={isGrowing(panel.plant) ? 'DIED' : undefined} />
    case 'family': {
      const { plant } = panel
      return (
        <Family
          key={plant.id}
          plant={plant}
          everything={everything}
          onPlant={toRelative}
          onEdit={() => go({ show: 'edit-parents', plant, from: panel })}
          {...leaving}
        />
      )
    }
    case 'edit-parents': {
      const { plant } = panel
      return (
        <EditParents
          {...adding}
          plant={plant}
          onDone={(saved) =>
            onDone(saved, (now) => {
              const updated = [...now.plants, ...now.past].find(({ id }) => id === plant.id)
              return updated && { show: 'family', plant: updated, from: from?.from }
            })
          }
          onCancel={leaving.onClose}
        />
      )
    }
    case 'results':
      return <Results everything={everything} onClose={onClose} />
    case 'safety':
      return (
        <PlantSafety
          who={panel.who}
          everything={everything}
          onWho={(who) => go({ ...panel, who })}
          onPlant={(plant) => go({ show: 'plant', plant, from: panel })}
          {...leaving}
        />
      )
    case 'past-plants':
      return (
        <PastPlants
          everything={everything}
          onPlant={(plant) => go({ show: 'past-plant', plant, from: panel })}
          onClose={onClose}
        />
      )
    case 'past-plant': {
      const { plant } = panel
      return (
        <PastPlant
          key={plant.id}
          plant={plant}
          everything={everything}
          onDone={onDone}
          onEdit={() => onward({ show: 'end-plant', plant })}
          onCutting={() => onward({ show: 'edit-cutting', plant })}
          onProblem={({ id }) => go({ show: 'problem', plantId: plant.id, problemId: id, from: panel })}
          onFamily={() => go({ show: 'family', plant, from: panel })}
          onPhoto={(photo) => go({ show: 'photos', plant, photoId: photo.id, from: panel })}
          onPhotoAdded={(photo) => photoSaved(plant, `Photo of ${plantName(plant)} added.`, photo.id, panel)}
          {...leaving}
        />
      )
    }
    case 'add-plant': {
      const { potId, back, run } = panel
      return (
        <AddPlant
          {...adding}
          potId={potId}
          onDone={(saved) =>
            onDone(saved, (now) => {
              const plant = now.plants.find(({ id }) => id === saved.id)
              const potId = plant?.placement?.container?.id
              return firstDate(now, saved, run && { show: 'next', added: 'plant', saved, potId })
            })
          }
          onCancel={back ? () => go(back) : onClose}
        />
      )
    }
    case 'next': {
      const { added, saved, potId } = panel
      const pot = everything.containers.find(({ id }) => id === potId)
      const addPlant = pot && (
        <Button
          key="plant"
          look={added === 'pot' ? 'primary' : 'secondary'}
          onClick={() => go({ show: 'add-plant', potId, back: panel, run: true })}
        >
          {added === 'pot' ? 'Add a plant to it' : 'Add another plant to this pot'}
        </Button>
      )
      const addPot = (
        <Button
          key="pot"
          look={added === 'pot' ? 'secondary' : 'primary'}
          onClick={() => go({ show: 'add-pot', startIn: pot?.location, back: panel })}
        >
          Add another pot
        </Button>
      )
      return (
        <Sheet title={saved.message.replace(/\.$/, '')} onLeave={() => onShow(saved)}>
          <SheetActions>
            {added === 'pot' ? [addPlant, addPot] : [addPot, addPlant]}
            <Button onClick={() => onShow(saved)}>Done</Button>
          </SheetActions>
        </Sheet>
      )
    }
    case 'tag':
      return (
        <ScannedPot
          id={panel.id}
          everything={everything}
          onDone={onDone}
          onWatered={(of, entry) => go({ show: 'watered', of, entry })}
          onAlready={onAlready}
          onLogCare={(pot) => go({ show: 'log-care', of: { pot }, back: panel })}
          onPast={(past) => {
            const pot = everything.containers.find(({ id }) => id === panel.id)
            if (pot) go({ show: 'log-care', of: { pot }, past, back: panel })
          }}
          onSeason={() => go({ show: 'season', back: panel })}
          onDetails={(pot) => go({ show: 'pot', pot, from: panel })}
          onMoveHere={(pot) => go({ show: 'move-here', pot, back: panel })}
          onAddPlant={(pot) => go({ show: 'add-plant', potId: pot.id, back: panel })}
          onClose={onClose}
        />
      )
    case 'pot-tag':
      return <PotTag pot={panel.pot} everything={everything} onBack={() => go(panel.back)} />
    case 'move-here':
      return (
        <MoveHere
          {...adding}
          pot={panel.pot}
          onDone={(saved) => {
            const plant = everything.plants.find(({ id }) => id === saved.id)
            return plant ? onRepotted(plant)(saved) : onDone(saved)
          }}
          onCancel={() => go(panel.back)}
        />
      )
    case 'move':
      return <MovePlant {...changing} plant={panel.plant} onDone={onRepotted(panel.plant)} />
    case 'plant': {
      const { plant } = panel
      const pot = everything.containers.find(({ id }) => id === plant.placement?.container?.id)
      return (
        <PlantDetails
          key={plant.id}
          plant={plant}
          everything={everything}
          onSchedule={(plant) => go({ show: 'schedule', plant, back: panel })}
          onPoleCare={(pot) => onward({ show: 'log-care', of: { pot } })}
          onPoleSchedule={(pot) => go({ show: 'pole-schedule', pot, back: panel })}
          onSeason={() => go({ show: 'season', back: panel })}
          onGuide={(plant) => go({ show: 'guide', plant, back: panel })}
          onNewSoil={(pot) => go({ show: 'new-soil', pot, back: panel })}
          onCloser={(pot) => go({ show: 'edit-pot', pot, closer: true, from, back: panel })}
          onSoil={() => pot && go({ show: 'soil', pot, back: panel })}
          onGrowth={() => go({ show: 'growth', ids: [plant.id], at: 0, back: panel })}
          onProblem={({ id }) => go({ show: 'problem', plantId: plant.id, problemId: id, from: panel })}
          onAddProblem={() => go({ show: 'add-problem', plant, from: panel })}
          onMove={() => onward({ show: 'move', plant })}
          onLogCare={() => onward({ show: 'log-care', of: { plant } })}
          onPast={(past) => go({ show: 'log-care', of: pot ? { pot } : { plant }, past, from, back: panel })}
          onCorrectCare={(entry) => onward({ show: 'correct-care', of: { plant }, entry })}
          onDone={onDone}
          onWatered={(of, entry) => go({ show: 'watered', of, entry })}
          onAlready={onAlready}
          onEdit={() => onward({ show: 'edit-plant', plant })}
          onCorrect={(history, stay) => onward({ show: 'correct-stay', plant, history, stay })}
          onRemove={(detail) => onward({ show: 'remove-plant', plant, detail })}
          onPhoto={(photo) => go({ show: 'photos', plant, photoId: photo.id, from: panel })}
          onPhotoAdded={(photo) => photoSaved(plant, `Photo of ${plantName(plant)} added.`, photo.id, panel)}
          onStage={(saved) =>
            onDone(saved, (now) => {
              const updated = now.plants.find(({ id }) => id === plant.id)
              return updated && { ...panel, plant: updated }
            })
          }
          onPotUp={() => onward({ show: 'pot-up', plant })}
          onCutting={() => onward({ show: 'edit-cutting', plant })}
          onSafety={() => (from?.show === 'safety' ? go(from) : go({ show: 'safety', who: 'pets', from: panel }))}
          onStartCutting={() => go({ show: 'add-cutting', parentId: plant.id, back: panel })}
          onEnd={() => onward({ show: 'end-plant', plant })}
          onFamily={() => go({ show: 'family', plant, from: panel })}
          onPot={pot && (() => visit({ show: 'pot', pot }))}
          {...leaving}
        />
      )
    }
    case 'photos': {
      const { plant } = panel
      return (
        <Photos
          // Another plant's, or another photo after adding one, starts afresh.
          key={`${plant.id} ${panel.photoId}`}
          plant={plant}
          photoId={panel.photoId}
          onCompare={(photos, photo) => go({ show: 'compare-photos', plant, photos, photo, from: panel })}
          onEdit={(photo) => go({ show: 'edit-photo', plant, photo, from: { ...panel, photoId: photo.id } })}
          onAdded={(photo) => photoSaved(plant, `Photo of ${plantName(plant)} added.`, photo.id, from)}
          onReminder={() => photoSaved(plant, `${plantName(plant)}'s photo reminder saved.`, panel.photoId, from)}
          {...leaving}
        />
      )
    }
    case 'compare-photos':
      return <ComparePhotos {...panel} {...leaving} />
    case 'edit-photo': {
      const { plant, photo } = panel
      return (
        <EditPhoto
          plant={plant}
          photo={photo}
          onSaved={() => photoSaved(plant, `Photo of ${plantName(plant)} corrected.`, photo.id, from?.from)}
          onRemove={() => go({ ...panel, show: 'remove-photo' })}
          onCancel={leaving.onClose}
        />
      )
    }
    case 'remove-photo': {
      const { plant, photo } = panel
      return (
        <RemovePhoto
          plant={plant}
          photo={photo}
          onRemoved={() => photoSaved(plant, `Photo of ${plantName(plant)} removed.`, undefined, from?.from)}
          onCancel={leaving.onClose}
        />
      )
    }
    case 'edit-plant':
      return <EditPlant {...changing} plant={panel.plant} onGuided={onGuided} />
    case 'remove-plant':
      return <RemovePlant {...changing} plant={panel.plant} detail={panel.detail} />
    case 'correct-stay':
      return (
        <CorrectStay
          {...changing}
          plant={panel.plant}
          history={panel.history}
          stay={panel.stay}
          onRemove={() => go({ ...panel, show: 'remove-stay' })}
        />
      )
    case 'remove-stay':
      return (
        <RemoveStay
          {...changing}
          plant={panel.plant}
          history={panel.history}
          stay={panel.stay}
        />
      )
    case 'pot': {
      const { pot } = panel
      return (
        <PotDetails
          pot={pot}
          everything={everything}
          onSchedule={(plant) => go({ show: 'schedule', plant, back: panel })}
          onPoleCare={(pot) => onward({ show: 'log-care', of: { pot } })}
          onPoleSchedule={(pot) => go({ show: 'pole-schedule', pot, back: panel })}
          onSeason={() => go({ show: 'season', back: panel })}
          onGuide={(plant) => go({ show: 'guide', plant, back: panel })}
          onNewSoil={(pot) => go({ show: 'new-soil', pot, back: panel })}
          onCloser={(pot) => go({ show: 'edit-pot', pot, closer: true, from, back: panel })}
          onSoil={() => go({ show: 'soil', pot, back: panel })}
          onAddPlant={() => go({ show: 'add-plant', potId: pot.id, back: panel })}
          onTag={() => go({ show: 'pot-tag', pot, back: panel })}
          onLogCare={() => onward({ show: 'log-care', of: { pot } })}
          onPast={(past) => go({ show: 'log-care', of: { pot }, past, from, back: panel })}
          onCorrectCare={(entry) => onward({ show: 'correct-care', of: { pot }, entry })}
          onDone={onDone}
          onWatered={(of, entry) => go({ show: 'watered', of, entry })}
          onAlready={onAlready}
          onEdit={() => onward({ show: 'edit-pot', pot })}
          onRemove={(detail) => onward({ show: 'remove-pot', pot, detail })}
          onPlant={(plant) => visit({ show: 'plant', plant })}
          {...leaving}
        />
      )
    }
    case 'edit-pot': {
      const { pot, closer, back } = panel
      return <PotForm {...changing} {...(back && { onCancel: () => go(back) })} pot={pot} closer={closer} />
    }
    case 'remove-pot':
      return <RemovePot {...changing} pot={panel.pot} detail={panel.detail} />
    case 'schedule':
      return (
        <ScheduleForm
          {...adding}
          plant={panel.plant}
          onNeedsSeason={(saved) => onDone(saved, () => ({ show: 'season', saved }))}
          onCancel={() => go(panel.back)}
        />
      )
    case 'pole-schedule':
      return <PoleSchedule {...adding} pot={panel.pot} onCancel={() => go(panel.back)} />
    case 'season': {
      const { back, saved, then } = panel
      const skip =
        saved &&
        (() => {
          skipWinter()
          if (then) go(then)
          else onShow(saved)
        })
      return (
        <SeasonForm
          {...adding}
          cancel={skip && 'Skip'}
          saved={saved?.message}
          onDone={(set) => {
            const both = saved && { ...saved, message: `${saved.message} ${set.message}` }
            return onDone(both ?? set, then && (() => then))
          }}
          onCancel={back ? () => go(back) : (skip ?? onClose)}
        />
      )
    }
    case 'last-watered': {
      const { plant, saved, then } = panel
      const after = (now: Everything) => firstDate(now, saved, then, true)
      return (
        <LastWatered
          {...adding}
          plant={plant}
          saved={saved}
          onDone={(done) => onDone(done, after)}
          onCancel={() => {
            const following = after(everything)
            if (following) go(following)
            else onShow(saved)
          }}
        />
      )
    }
    case 'guide': {
      const { plant, back } = panel
      const { guide } = plant
      return guide ? (
        <GuideSheet
          plant={{ ...plant, guide }}
          pot={everything.containers.find(({ id }) => id === plant.placement?.container?.id)}
          onBack={() => go(back)}
        />
      ) : (
        <UseGuide {...adding} plant={plant} onGuided={onGuided} onCancel={() => go(back)} />
      )
    }
    case 'job': {
      const { tasks } = panel
      return (
        <JobSheet
          {...adding}
          tasks={tasks}
          onTick={(task) => {
            onClose()
            onTick(task)
          }}
          onAlready={onAlready}
          onDetails={() => go(detailsOf(tasks[0].item, everything))}
        />
      )
    }
    case 'soil': {
      const { pot, back } = panel
      const due = pot.next?.water
      const plant = due && due.on !== null && everything.plants.find(({ id }) => id === due.plantId)
      if (!plant) return null
      return (
        <SoilSheet
          pot={pot}
          due={due}
          plant={plant}
          everything={everything}
          onDone={onDone}
          onAlready={onAlready}
          onBack={() => go(back)}
        />
      )
    }
    case 'add-problem': {
      const { plant } = panel
      return (
        <ProblemForm
          plant={plant}
          everything={everything}
          onCancel={leaving.onClose}
          onDone={(saved, before) =>
            onDone(saved, (now) => {
              const updated = now.plants.find(({ id }) => id === plant.id)
              const added = updated?.problems.find(({ id }) => before.every((one) => one.id !== id))
              if (!updated || !added || neighbours(updated, added, now).length === 0) return undefined
              return { show: 'check-nearby', plantId: plant.id, problemId: added.id, from: undefined }
            })
          }
        />
      )
    }
    case 'problem':
    case 'edit-problem':
    case 'check-nearby':
    case 'remove-problem': {
      const { plantId, problemId } = panel
      const plant = [...everything.plants, ...everything.past].find(({ id }) => id === plantId)
      const problem = plant?.problems.find(({ id }) => id === problemId)
      if (!plant || !problem) {
        return (
          <Sheet title="That's not here any more" onLeave={onClose}>
            <SheetActions>
              <Button onClick={onClose}>Close</Button>
            </SheetActions>
          </Sheet>
        )
      }
      const to = (show: typeof panel.show) => go({ show, plantId, problemId, from })
      const back = () => to('problem')
      /** Its details were opened with the plant as it was. */
      const again = (now: Everything): Panel => {
        const updated = now.plants.find(({ id }) => id === plantId)
        const before = from?.show === 'plant' && updated ? { ...from, plant: updated } : from
        return { show: 'problem', plantId, problemId, from: before }
      }
      if (panel.show === 'edit-problem') {
        return <ProblemForm plant={plant} problem={problem} everything={everything} onCancel={back} onDone={(saved) => onDone(saved, again)} />
      }
      if (panel.show === 'check-nearby') {
        // Straight after adding one, there's nothing to go back to.
        return <CheckNearby {...adding} plant={plant} problem={problem} onCancel={from ? back : onClose} />
      }
      if (panel.show === 'remove-problem') {
        return <RemoveProblem {...adding} plant={plant} problem={problem} onCancel={back} />
      }
      return (
        <ProblemSheet
          // Its photos are loaded once, and a change can take the button that made it. Starting afresh
          // puts the focus back on the title.
          key={[plant.photo?.id, problem.times, problem.treatments.length, problem.ended?.on].join(' ')}
          plant={plant}
          problem={problem}
          everything={everything}
          onDone={(saved, stay) => onDone(saved, stay && again)}
          onEdit={() => to('edit-problem')}
          onNearby={() => to('check-nearby')}
          onRemove={() => to('remove-problem')}
          onPhoto={(photo) => go({ show: 'photos', plant, photoId: photo.id, from: panel })}
          {...leaving}
        />
      )
    }
    case 'growth': {
      const { ids, at, back } = panel
      const next: Panel | undefined = at + 1 < ids.length ? { ...panel, at: at + 1 } : undefined
      const leave = back ? () => go(back) : onClose
      return (
        <GrowthSheet
          key={ids[at]}
          everything={everything}
          ids={ids}
          at={at}
          onNext={() => (next ? go(next) : leave())}
          onDone={(saved) => onDone(saved, next && (() => next))}
          onClose={leave}
        />
      )
    }
    case 'new-soil': {
      const { pot, back, saved, on } = panel
      return (
        <NewSoil
          {...adding}
          pot={pot}
          on={on}
          saved={saved}
          onCancel={back ? () => go(back) : saved ? () => onShow(saved) : onClose}
        />
      )
    }
    case 'log-room':
      return <LogRoom {...adding} from={panel.room} />
    case 'round': {
      const next = (round: RoundSoFar): Panel => ({ show: 'round', round })
      return (
        <Round
          everything={everything}
          round={panel.round}
          go={(round) => go(next(round))}
          onDone={(saved, round) => onDone(saved, round && (() => next(round)))}
          onShow={onShow}
          onClose={onClose}
        />
      )
    }
    case 'trip':
      return <Away everything={everything} reload={onReload} onBack={onClose} closeWords="Close" />
    case 'my-plants':
      return <MyPlants {...adding} />
    case 'log-care': {
      const { of, past, back } = panel
      return (
        <LogCare
          {...changing}
          {...(back && { onCancel: () => go(back) })}
          of={of}
          past={past}
        />
      )
    }
    case 'correct-care':
      return (
        <CorrectCare
          {...changing}
          of={panel.of}
          entry={panel.entry}
          onRemove={() => go({ ...panel, show: 'remove-care' })}
        />
      )
    case 'remove-care':
      return <RemoveCare {...changing} of={panel.of} entry={panel.entry} />
    case 'already':
      return <AlreadyDone {...adding} of={panel.of} entry={panel.entry} />
    case 'watered':
      return (
        <WateredToday
          {...adding}
          of={panel.of}
          entry={panel.entry}
          onAgain={() => {
            onClose()
            onWater(panel.of, panel.entry)
          }}
        />
      )
  }
}
