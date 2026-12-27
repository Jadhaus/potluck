import type { Container, ContainerDetail, Location, Placement, Plant } from '@potluck/shared'
import type { Everything } from './api'
import { PlantDetails, PotDetails } from './Details'
import { AddPlant, CorrectStay, EditPlant, MovePlant, PotForm, type Saved } from './forms'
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
  | { show: 'remove-plant'; plant: Plant; history: Placement[] }
  | { show: 'correct-stay'; plant: Plant; history: Placement[]; stay: Placement }
  | { show: 'remove-stay'; plant: Plant; history: Placement[]; stay: Placement }
  | { show: 'pot'; pot: Container }
  | { show: 'edit-pot'; pot: Container }
  | { show: 'remove-pot'; pot: Container; history: ContainerDetail['history'] }

/** The one open sheet. Leaving a form that was opened from the details goes back to them. */
export function OpenPanel(props: {
  panel: Panel
  everything: Everything
  go: (next: Panel) => void
  /** Reloads, then opens `next` or shows what was saved. */
  onDone: (saved: Saved, next?: (now: Everything) => Panel) => Promise<void>
  onShow: (saved: Saved) => void
  onClose: () => void
}) {
  const { panel, everything, go, onDone, onShow, onClose } = props
  const names = nameAll(everything)
  const adding = { everything, onDone, onCancel: onClose }
  const changing = {
    everything,
    onDone,
    onCancel: () => {
      if ('plant' in panel) go({ show: 'plant', plant: panel.plant })
      if ('pot' in panel) go({ show: 'pot', pot: panel.pot })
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
      return <MovePlant {...adding} plant={panel.plant} />
    case 'plant': {
      const { plant } = panel
      return (
        <PlantDetails
          name={names.plants.get(plant.id) ?? plantName(plant)}
          plant={plant}
          everything={everything}
          onEdit={() => go({ show: 'edit-plant', plant })}
          onCorrect={(history, stay) => go({ show: 'correct-stay', plant, history, stay })}
          onRemove={(history) => go({ show: 'remove-plant', plant, history })}
          onClose={onClose}
        />
      )
    }
    case 'edit-plant':
      return <EditPlant {...changing} plant={panel.plant} />
    case 'remove-plant':
      return <RemovePlant {...changing} plant={panel.plant} history={panel.history} />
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
          onAddPlant={() => go({ show: 'add-plant', potId: pot.id, back: panel })}
          onEdit={() => go({ show: 'edit-pot', pot })}
          onRemove={(history) => go({ show: 'remove-pot', pot, history })}
          onClose={onClose}
        />
      )
    }
    case 'edit-pot':
      return <PotForm {...changing} pot={panel.pot} />
    case 'remove-pot':
      return <RemovePot {...changing} pot={panel.pot} history={panel.history} />
  }
}
