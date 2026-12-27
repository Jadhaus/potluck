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
import { AddPlant, CorrectStay, EditPlant, MovePlant, PotForm, type Saved } from './forms'
import { LogRoom } from './LogRoom'
import { ScheduleForm, SeasonForm } from './schedule'
import { RemovePlant, RemovePot, RemoveStay } from './remove'
import { Sheet } from './Sheet'
import { Button, SheetActions } from './ui'
import { nameAll, plantName } from './words'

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
  | { show: 'log-room' }
  | { show: 'schedule'; plant: Plant; back: Panel }
  /** `saved` is a schedule that was just saved, and still has to be said. */
  | { show: 'season'; back?: Panel; saved?: Saved }
  | { show: 'log-care'; of: Subject }
  | { show: 'watered' | 'correct-care' | 'remove-care'; of: Subject; entry: CareEntry }

/** The one open sheet. Leaving a form that was opened from the details goes back to them. */
export function OpenPanel(props: {
  panel: Panel
  everything: Everything
  go: (next: Panel) => void
  /** Reloads, then opens `next` or shows what was saved. */
  onDone: (saved: Saved, next?: (now: Everything) => Panel) => Promise<void>
  onShow: (saved: Saved) => void
  onWater: (of: Subject) => void
  onClose: () => void
}) {
  const { panel, everything, go, onDone, onShow, onWater, onClose } = props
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
            onDone(
              saved,
              run &&
                ((now) => {
                  const plant = now.plants.find(({ id }) => id === saved.id)
                  return { show: 'next', added: 'plant', saved, potId: plant?.placement?.container?.id }
                }),
            )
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
      return <EditPlant {...changing} plant={panel.plant} />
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
      const { back, saved } = panel
      const leave = saved ? () => onShow(saved) : onClose
      return <SeasonForm {...adding} onCancel={back ? () => go(back) : leave} />
    }
    case 'log-room':
      return <LogRoom {...adding} />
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
