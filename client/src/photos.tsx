import type { Photo, Plant, PlantDetail } from '@potluck/shared'
import { useId, useState, type ChangeEvent } from 'react'
import { api, ApiError } from './api'
import { useLoaded } from './Details'
import { DayField, read } from './forms'
import { Icon, photoUrl } from './pictures'
import { Sheet } from './Sheet'
import { Button, Form, SelectField, SheetActions } from './ui'
import { dayWords, numbered, plantName, today } from './words'

/** The newest photo of any of these. */
export const latestPhoto = (plants: Plant[]): Photo | undefined =>
  plants
    .flatMap(({ photo }) => photo ?? [])
    .reduce<Photo | undefined>((best, one) => (best && best.on >= one.on ? best : one), undefined)

/** Someone asked to be reminded, and it's been that long. */
export function needsPhoto({ photo, photoMonths }: Plant): boolean {
  if (!photoMonths) return false
  if (!photo) return true
  const due = new Date(`${photo.on}T00:00:00Z`)
  const day = due.getUTCDate()
  due.setUTCMonth(due.getUTCMonth() + photoMonths)
  // A month after January 31 is the end of February, not early March.
  if (due.getUTCDate() !== day) due.setUTCDate(0)
  return due.toISOString().slice(0, 10) <= today()
}

/** Short enough to sit under a round photo: the day this year, and the month before that. */
function shortDay(day: string) {
  const thisYear = day.slice(0, 4) === today().slice(0, 4)
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
    month: 'short',
    ...(thisYear ? { day: 'numeric' } : { year: 'numeric' }),
    timeZone: 'UTC',
  })
}

const altFor = (plant: Plant, photo: Photo) => `${plantName(plant)} on ${dayWords(photo.on)}`
const dimmed = 'dark:brightness-[.82]'
const round = 'size-[78px] rounded-full'

/** Naming these, not "any image", has an iPhone turn its own format into a JPEG first. */
const readable = 'image/jpeg,image/png,image/webp'

/** Opens the camera or the photo library. The photo is saved as soon as one is picked. */
function AddButton(props: {
  look: 'camera' | 'image'
  words: string
  busy: boolean
  className?: string
  onPick: (event: ChangeEvent<HTMLInputElement>) => void
}) {
  const { look, words, busy, className = '', onPick } = props
  const id = useId()
  return (
    <li className={`shrink-0 ${busy ? 'opacity-60' : ''} ${className}`}>
      <label className="group grid cursor-pointer justify-items-center gap-1 rounded-control text-[0.9375rem] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
        <input
          type="file"
          accept={readable}
          capture={look === 'camera' ? 'environment' : undefined}
          aria-labelledby={id}
          aria-disabled={busy}
          className="sr-only"
          // Really disabling it would lose the keyboard's place.
          onClick={(event) => {
            if (busy) event.preventDefault()
          }}
          onChange={onPick}
        />
        <span className={`grid place-items-center border-2 border-muted text-muted group-hover:bg-soft ${round}`}>
          <Icon of={look} className="size-7" />
        </span>
        <span id={id}>
          {words}
          <span className="sr-only"> a photo</span>
        </span>
      </label>
    </li>
  )
}

/** Adding a photo, then every photo, newest first. */
export function PhotoStrip(props: {
  plant: Plant
  photos: Photo[]
  /** The one shown large. Without it, the latest is marked. */
  current?: Photo
  onOpen: (photo: Photo) => void
  onAdded: (photo: Photo) => Promise<void>
}) {
  const { plant, photos, current, onOpen, onAdded } = props
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const labels = numbered(photos.map(({ on }) => `Photo from ${dayWords(on)}`))
  const marked = current ?? photos[0]

  async function add(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    setBusy(true)
    setProblem(undefined)
    try {
      await onAdded(await api.addPhoto(plant.id, file, today()))
    } catch (err) {
      setProblem(`Not saved. ${err instanceof ApiError ? err.message : 'Something went wrong. Try again.'}`)
    } finally {
      // So the same photo can be picked again.
      input.value = ''
      setBusy(false)
    }
  }

  const adding = { busy, onPick: (event: ChangeEvent<HTMLInputElement>) => void add(event) }
  return (
    <div className="grid min-w-0 gap-2">
      {/* The sheet for photos already says so. */}
      <h3 className={current ? 'sr-only' : 'text-lg leading-[1.15]'}>Photos</h3>
      <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 py-1">
        {/* Only phones and tablets go straight to a camera. */}
        <AddButton look="camera" words="Take" className="hidden pointer-coarse:block" {...adding} />
        <AddButton look="image" words="Choose" {...adding} />
        {photos.map((photo, i) => (
          <li key={photo.id} className="shrink-0">
            <button
              type="button"
              aria-label={labels[i]}
              aria-current={current && current.id === photo.id ? 'true' : undefined}
              className="grid justify-items-center gap-1 rounded-control text-[0.9375rem]"
              onClick={() => onOpen(photo)}
            >
              <span
                className={`border-[2.5px] p-0.5 ${round} ${photo.id === marked?.id ? 'border-accent' : 'border-line'}`}
              >
                <img
                  src={photoUrl(photo, 'small')}
                  alt=""
                  loading="lazy"
                  className={`size-full rounded-full bg-soft object-cover ${dimmed}`}
                />
              </span>
              <span className={photo.id === current?.id ? 'font-semibold' : ''}>{shortDay(photo.on)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className="text-muted empty:hidden">
        {busy && 'Saving the photo…'}
      </p>
      {problem && (
        <p role="alert" className="font-semibold text-warning">
          {problem}
        </p>
      )}
    </div>
  )
}

/** One large photo, with all of them below to choose from. */
export function Photos(props: {
  plant: Plant
  photoId?: string
  onCompare: (photos: Photo[], photo: Photo) => void
  onEdit: (photo: Photo) => void
  onAdded: (photo: Photo) => Promise<void>
  onReminder: () => Promise<void>
  onClose: () => void
  closeWords?: string
}) {
  const { plant, onAdded } = props
  const state = useLoaded<PlantDetail>(api.plant, plant.id)
  const [chosen, setChosen] = useState(props.photoId)
  const photos = typeof state === 'object' ? state.photos : undefined
  const photo = photos?.find(({ id }) => id === chosen) ?? photos?.[0]

  return (
    <Sheet title={`Photos of ${plantName(plant)}`} onLeave={props.onClose}>
      {photo && (
        <figure className="grid gap-2">
          <img
            key={photo.id}
            src={photoUrl(photo, 'large')}
            alt={altFor(plant, photo)}
            width={photo.width}
            height={photo.height}
            className={`mx-auto max-h-[42dvh] w-auto max-w-full rounded-card bg-soft object-contain ${dimmed}`}
          />
          <figcaption className="flex items-center gap-3">
            <span aria-live="polite" className="flex-1">
              Taken {dayWords(photo.on)}
            </span>
            <Button look="quiet" aria-label="Edit this photo" onClick={() => props.onEdit(photo)}>
              Edit
            </Button>
          </figcaption>
        </figure>
      )}
      {photos?.length === 0 && (
        <p className="text-muted">None yet. Add one now and then to see how it grows.</p>
      )}
      {photos && (
        <PhotoStrip
          plant={plant}
          photos={photos}
          current={photo}
          onOpen={({ id }) => setChosen(id)}
          onAdded={onAdded}
        />
      )}
      {photos && (photo || plant.photoMonths) && (
        <Reminder plant={plant} onSaved={props.onReminder} />
      )}
      {state === 'loading' && <p role="status">Loading…</p>}
      {state === 'failed' && <p role="alert">Couldn't load the photos. Close this and try again.</p>}
      <SheetActions>
        {photos && photo && photos.length > 1 && (
          <Button look="primary" onClick={() => props.onCompare(photos, photo)}>
            Compare
          </Button>
        )}
        <Button className="ml-auto" onClick={props.onClose}>
          {props.closeWords ?? 'Close'}
        </Button>
      </SheetActions>
    </Sheet>
  )
}

const waits = { 1: 'Every month', 3: 'Every 3 months', 6: 'Every 6 months', 12: 'Every year' }

function Reminder({ plant, onSaved }: { plant: Plant; onSaved: () => Promise<void> }) {
  const [months, setMonths] = useState(String(plant.photoMonths ?? ''))
  const [state, setState] = useState<'busy' | 'saved'>()
  const [problem, setProblem] = useState<string>()

  async function choose(value: string) {
    if (state === 'busy') return
    const before = months
    setMonths(value)
    setState('busy')
    setProblem(undefined)
    try {
      await api.editPlant(plant.id, { photoMonths: value ? Number(value) : null })
      await onSaved()
      setState('saved')
    } catch (err) {
      setMonths(before)
      setState(undefined)
      setProblem(`Not saved. ${err instanceof ApiError ? err.message : 'Something went wrong. Try again.'}`)
    }
  }

  return (
    <div>
      <SelectField
        label="Remind me on Today to take a new one"
        optional={false}
        value={months}
        onChange={(event) => void choose(event.target.value)}
      >
        <option value="">Never</option>
        {Object.entries(waits).map(([value, words]) => (
          <option key={value} value={value}>
            {words}
          </option>
        ))}
      </SelectField>
      {/* It's saved as soon as it's changed, so say so. */}
      <p role="status" className="mt-1 text-muted empty:hidden">
        {state === 'saved' && 'Saved.'}
      </p>
      {problem && (
        <p role="alert" className="mt-1 font-semibold text-warning">
          {problem}
        </p>
      )}
    </div>
  )
}

/** Any two, side by side. Starts with the one that was open beside the oldest, or the latest if that is the oldest. */
export function ComparePhotos(props: {
  plant: Plant
  photos: Photo[]
  photo: Photo
  onClose: () => void
  closeWords?: string
}) {
  const { plant, photos, photo } = props
  const oldest = photos.at(-1)!
  const [ids, setIds] = useState(
    photo.id === oldest.id ? [photo.id, photos[0]!.id] : [oldest.id, photo.id],
  )
  // Short, because these have half the width.
  const days = photos.map(({ on }, i) => {
    const sameDay = photos.filter((other) => other.on === on)
    return dayWords(on) + (sameDay.length > 1 ? ` (${sameDay.indexOf(photos[i]!) + 1})` : '')
  })

  return (
    <Sheet title={`Compare ${plantName(plant)}`} onLeave={props.onClose}>
      <div className="grid grid-cols-2 gap-3">
        {['Left photo', 'Right photo'].map((label, side) => {
          const shown = photos.find(({ id }) => id === ids[side])!
          return (
            <div key={label} className="grid min-w-0 content-between gap-3">
              <img
                src={photoUrl(shown, 'large')}
                alt={altFor(plant, shown)}
                width={shown.width}
                height={shown.height}
                className={`max-h-[50dvh] w-full rounded-card object-contain ${dimmed}`}
              />
              <SelectField
                label={label}
                optional={false}
                value={shown.id}
                onChange={(event) => setIds(ids.map((id, i) => (i === side ? event.target.value : id)))}
              >
                {photos.map(({ id }, i) => (
                  <option key={id} value={id}>
                    {days[i]}
                  </option>
                ))}
              </SelectField>
            </div>
          )
        })}
      </div>
      <SheetActions>
        <Button className="ml-auto" onClick={props.onClose}>
          {props.closeWords ?? 'Close'}
        </Button>
      </SheetActions>
    </Sheet>
  )
}

interface OnePhoto {
  plant: Plant
  photo: Photo
  onCancel: () => void
}

export function EditPhoto(props: OnePhoto & { onSaved: () => Promise<void>; onRemove: () => void }) {
  const { photo } = props
  async function save(data: FormData) {
    await api.correctPhoto(photo.id, read(data, 'on') ?? '')
    await props.onSaved()
  }
  return (
    <Form title="Edit photo" submit="Save changes" onSubmit={save} onCancel={props.onCancel}>
      <Thumb {...props} />
      <DayField label="Taken on" start={photo.on} />
      <Button look="quiet" className="justify-self-start" onClick={props.onRemove}>
        Remove this photo
      </Button>
    </Form>
  )
}

export function RemovePhoto(props: OnePhoto & { onRemoved: () => Promise<void> }) {
  const { plant, photo } = props
  async function remove() {
    await api.removePhoto(photo.id)
    await props.onRemoved()
  }
  return (
    <Form
      title="Remove this photo?"
      submit="Remove photo"
      danger
      cancel="Keep it"
      onSubmit={remove}
      onCancel={props.onCancel}
    >
      <Thumb {...props} />
      <p>
        This deletes the photo of {plantName(plant)} from {dayWords(photo.on)}. It can't be undone.
      </p>
    </Form>
  )
}

const Thumb = ({ plant, photo }: { plant: Plant; photo: Photo }) => (
  <img src={photoUrl(photo, 'small')} alt={altFor(plant, photo)} className={`object-cover ${round} ${dimmed}`} />
)
