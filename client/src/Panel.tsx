import type {
  CareEntry,
  Container,
  ContainerDetail,
  Location,
  Placement,
  Plant,
  PlantDetail,
} from '@potluck/shared'
import type { Everything } from './api'
import { CorrectCare, LogCare, RemoveCare, WateredToday, type Subject } from './care'
import { PlantDetails, PotDetails } from './Details'
import {
  AddPlant,
  CorrectStay,
  EditPlant,
  LastWatered,
  MovePlant,
  PotForm,
  UseGuide,
  type Saved,
} from './forms'
import { GuideSheet } from './guide'
import { JobSheet } from './Job'
import { LogRoom } from './LogRoom'
import { needsSeason, ScheduleForm, SeasonForm } from './schedule'
import { RemovePlant, RemovePot, RemoveStay } from './remove'
import { Sheet } from './Sheet'
import type { Task } from './Today'
import { Button, SheetActions } from './ui'
import { nameAll, plantName, skipWinter, winterSkipped } from './words'

export type Panel =
  /** Leaving either goes to `back`. `run` is for adding one thing after another. */
  | { show: 'add-pot'; startIn?: Location | null; back?: Panel }
  | { show: 'add-plant'; potId?: string; back?: Panel; run?: true }
  | { show: 'next'; added: 'pot' | 'plant'; saved: Saved; potId: string | undefined }
  | { show: 'move'; plant: Plant }
  | { show: 'plant'; plant: Plant }
  | { show: 'edit-plant'; plant: Plant }
  | { show: 'remove-plant'; plant: Plant; detail: PlantDetail }
  | { show: 'correct-stay'; plant: Plant; history: Placement[]; stay: Placement }
  | { show: 'remove-stay'; plant: Plant; history: Placement[]; stay: Placement }
  | { show: 'pot'; pot: Container }
  | { show: 'edit-pot'; pot: Container }
  | { show: 'remove-pot'; pot: Container; detail: ContainerDetail }
  /** From Today, `from` has the room and what's due there. */
  | { show: 'log-room'; from?: { roomId: string; due: string[] } }
  /** What's left to do today for one pot or plant. */
  | { show: 'job'; tasks: [Task, ...Task[]] }
  | { show: 'schedule'; plant: Plant; back: Panel }
  /** `saved` was just saved, and still has to be said. `then` comes after it. */
  | { show: 'season'; back?: Panel; saved?: Saved; then?: Panel }
  | { show: 'last-watered'; plant: Plant; saved: Saved; then?: Panel }
  | { show: 'guide'; plant: Plant; back: Panel }
  | { show: 'log-care'; of: Subject }
  | { show: 'watered' | 'correct-care' | 'remove-care'; of: Subject; entry: CareEntry }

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

/** The one open sheet. Leaving a form that was opened from the details goes back to them. */
export function OpenPanel(props: {
  panel: Panel
  everything: Everything
  go: (next: Panel) => void
  /** Reloads, then opens `next` or shows what was saved. */
  onDone: (saved: Saved, next?: (now: Everything) => Panel | undefined) => Promise<void>
  onShow: (saved: Saved) => void
  onWater: (of: Subject) => void
  onTick: (task: Task) => void
  onClose: () => void
}) {
  const { panel, everything, go, onDone, onShow, onWater, onTick, onClose } = props
  const names = nameAll(everything)
  const adding = { everything, onDone, onCancel: onClose }
  const changing = {
    everything,
    onDone,
    onCancel: () => {
      const of = 'of' in panel ? panel.of : panel
      if ('plant' in of) go({ show: 'plant', plant: of.plant })
      if ('pot' in of) go({ show: 'pot', pot: of.pot })
    },
  }

  const onGuided = (saved: Saved) => onDone(saved, (now) => firstDate(now, saved))

  switch (panel.show) {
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
    case 'move':
      return <MovePlant {...changing} plant={panel.plant} />
    case 'plant': {
      const { plant } = panel
      return (
        <PlantDetails
          name={names.plants.get(plant.id) ?? plantName(plant)}
          plant={plant}
          everything={everything}
          onSchedule={(plant) => go({ show: 'schedule', plant, back: panel })}
          onSeason={() => go({ show: 'season', back: panel })}
          onGuide={(plant) => go({ show: 'guide', plant, back: panel })}
          onMove={() => go({ show: 'move', plant })}
          onLogCare={() => go({ show: 'log-care', of: { plant } })}
          onCorrectCare={(entry) => go({ show: 'correct-care', of: { plant }, entry })}
          onEdit={() => go({ show: 'edit-plant', plant })}
          onCorrect={(history, stay) => go({ show: 'correct-stay', plant, history, stay })}
          onRemove={(detail) => go({ show: 'remove-plant', plant, detail })}
          onClose={onClose}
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
          name={names.pots.get(pot.id) ?? 'Pot'}
          pot={pot}
          everything={everything}
          onSchedule={(plant) => go({ show: 'schedule', plant, back: panel })}
          onSeason={() => go({ show: 'season', back: panel })}
          onGuide={(plant) => go({ show: 'guide', plant, back: panel })}
          onAddPlant={() => go({ show: 'add-plant', potId: pot.id, back: panel })}
          onLogCare={() => go({ show: 'log-care', of: { pot } })}
          onCorrectCare={(entry) => go({ show: 'correct-care', of: { pot }, entry })}
          onEdit={() => go({ show: 'edit-pot', pot })}
          onRemove={(detail) => go({ show: 'remove-pot', pot, detail })}
          onClose={onClose}
        />
      )
    }
    case 'edit-pot':
      return <PotForm {...changing} pot={panel.pot} />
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
        <GuideSheet plant={{ ...plant, guide }} onBack={() => go(back)} />
      ) : (
        <UseGuide {...adding} plant={plant} onGuided={onGuided} onCancel={() => go(back)} />
      )
    }
    case 'job': {
      const { tasks } = panel
      const { of } = tasks[0].item
      return (
        <JobSheet
          {...adding}
          tasks={tasks}
          onTick={(task) => {
            onClose()
            onTick(task)
          }}
          onDetails={() => go('pot' in of ? { show: 'pot', ...of } : { show: 'plant', ...of })}
        />
      )
    }
    case 'log-room':
      return <LogRoom {...adding} from={panel.from} />
    case 'log-care': {
      const { of } = panel
      const potId = 'plant' in of && of.plant.placement?.container?.id
      const pot = everything.containers.find(({ id }) => id === potId)
      return (
        <LogCare
          key={pot ? 'plant' : 'pot'}
          {...changing}
          of={of}
          onLogPot={pot && (() => go({ show: 'log-care', of: { pot } }))}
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
    case 'watered':
      return (
        <WateredToday
          {...adding}
          of={panel.of}
          entry={panel.entry}
          onAgain={() => {
            onClose()
            onWater(panel.of)
          }}
        />
      )
  }
}
