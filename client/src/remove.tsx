import type { CareEntry, Container, ContainerDetail, Plant, PlantDetail } from '@potluck/shared'
import { api } from './api'
import type { FormProps, StayOf } from './forms'
import { Sheet } from './Sheet'
import { Button, Form, SheetActions } from './ui'
import { dayWords, listPlants, nameAll, pastPlace, plantName, stayWords } from './words'

/** The one after it, or the one before if it was last. */
function neighbour(items: { id: string }[], id: string): string | undefined {
  const index = items.findIndex((item) => item.id === id)
  return (items[index + 1] ?? items[index - 1])?.id
}

const entries = (care: CareEntry[]) =>
  care.length === 1 ? '1 care entry' : `${care.length} care entries`

export function RemovePlant(props: FormProps & { plant: Plant; detail: PlantDetail }) {
  const { plant, detail, everything, onDone, onCancel } = props
  const name = nameAll(everything).plants.get(plant.id) ?? plantName(plant)
  const { history } = detail
  const first = history.at(-1)
  // Its pots keep theirs.
  const own = detail.care.filter((entry) => !entry.container)

  async function remove() {
    await api.removePlant(plant.id)
    const potless = everything.plants.filter((other) => !other.placement?.container)
    await onDone({
      id: plant.placement?.container?.id ?? neighbour(potless, plant.id),
      message: `${plantName(plant)} removed.`,
      removed: true,
    })
  }

  return (
    <Form
      title={`Remove ${name}?`}
      submit="Remove plant"
      danger
      cancel="Keep it"
      onSubmit={remove}
      onCancel={onCancel}
    >
      <p>
        This deletes {plantName(plant)}
        {Object.values(plant.follows).some((whose) => whose === 'OWN' || whose === 'OFF') &&
          ', its schedule'}
        {first &&
          ` and its history: ${history.length === 1 ? '1 stay' : `${history.length} stays`} since ${dayWords(first.startedOn)}`}
        {own.length > 0 && `, and ${entries(own)} of its own`}
        {detail.photos.length > 0 &&
          `, and ${detail.photos.length === 1 ? 'its photo' : `all ${detail.photos.length} photos`}`}
        . It can't be undone.
      </p>
      <p>
        Only remove a plant you added by mistake. If it died or went to a new home, choose “Died or
        gone” instead, so its history isn't lost.
      </p>
    </Form>
  )
}

export function RemovePot(props: FormProps & { pot: Container; detail: ContainerDetail }) {
  const { pot, detail, everything, onDone, onCancel } = props
  const name = nameAll(everything).pots.get(pot.id) ?? 'this pot'
  const lived = [...new Map(detail.history.map(({ plant }) => [plant.id, plant])).values()]

  if (lived.length > 0) {
    const one = lived.length === 1
    return (
      <Sheet title={`${name} can't be removed`} onLeave={onCancel}>
        <p>
          {listPlants(lived)} {one ? 'has' : 'have'} lived in it, so removing it would leave a gap in{' '}
          {one ? "that plant's" : "those plants'"} history.
        </p>
        <p>
          If {one ? "that's" : "they're"} a mistake, open the plant's details and correct its
          history. Then you can remove the pot.
        </p>
        <SheetActions>
          <Button onClick={onCancel}>Back</Button>
        </SheetActions>
      </Sheet>
    )
  }

  async function remove() {
    await api.removeContainer(pot.id)
    await onDone({
      id: neighbour(everything.containers, pot.id),
      message: `${name} removed.`,
      removed: true,
    })
  }

  return (
    <Form
      title={`Remove ${name}?`}
      submit="Remove pot"
      danger
      cancel="Keep it"
      onSubmit={remove}
      onCancel={onCancel}
    >
      <p>
        This deletes the pot and its details
        {detail.care.length > 0 && `, with ${entries(detail.care)}`}. No plants have lived in it. It
        can't be undone.
      </p>
    </Form>
  )
}

export function RemoveStay({ plant, history, stay, everything, onDone, onCancel }: FormProps & StayOf) {
  const place = pastPlace(stay, plant.id, everything).name
  const index = history.indexOf(stay)
  const [after, before] = [history[index - 1], history[index + 1]]

  async function remove() {
    await api.removeStay(plant.id, stay.id)
    await onDone({ id: plant.id, message: `${plantName(plant)}'s history corrected.` })
  }

  return (
    <Form
      title="Remove this from the history?"
      submit={before ? 'Remove move' : 'Remove from history'}
      danger
      cancel="Keep it"
      onSubmit={remove}
      onCancel={onCancel}
    >
      <p>
        <strong className="block">{place}</strong>
        {stayWords(stay)}
      </p>
      <p>
        {before
          ? `${plantName(plant)} will count as staying where it was before: ${pastPlace(before, plant.id, everything).name}.`
          : after && `${plantName(plant)}'s history will start on ${dayWords(after.startedOn)}.`}{' '}
        It can't be undone.
      </p>
    </Form>
  )
}
