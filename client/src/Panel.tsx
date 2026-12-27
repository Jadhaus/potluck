import type { Container, ContainerDetail, Placement, Plant } from '@potluck/shared'
import type { Everything } from './api'
import { PlantDetails, PotDetails } from './Details'
import { AddPlant, CorrectStay, EditPlant, MovePlant, PotForm, type Saved } from './forms'
import { RemovePlant, RemovePot, RemoveStay } from './remove'
import { nameAll, plantName } from './words'

export type Panel =
  | { show: 'add-pot' }
  | { show: 'add-plant' }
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
  onDone: (saved: Saved) => Promise<void>
  onClose: () => void
}) {
  const { panel, everything, go, onDone, onClose } = props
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
    case 'add-pot':
      return <PotForm {...adding} />
    case 'add-plant':
      return <AddPlant {...adding} />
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
