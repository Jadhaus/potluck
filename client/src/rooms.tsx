import {
  airProblems,
  place,
  toFahrenheit,
  type Location,
  type Plant,
  type ReadingKind,
  type RoomSensors,
  type RoomSensorsInput,
} from '@potluck/shared'
import { useState } from 'react'
import { api, type Everything } from './api'
import { Sheet } from './Sheet'
import { Button, Fold, Form, GoRow, SelectField, SheetActions } from './ui'
import { degrees } from './words'

type Known = NonNullable<RoomSensors>

/** What a sensor said, such as "68 °F (20 °C)" or "34% humidity". */
const readingWords = (kind: ReadingKind, value: number) =>
  kind === 'HUMIDITY'
    ? `${Math.round(value)}% humidity`
    : `${toFahrenheit(value)}\u00a0°F (${Math.round(value)}\u00a0°C)`

const kindWords = { TEMPERATURE: 'Temperature', HUMIDITY: 'Humidity' } satisfies Record<ReadingKind, string>
const problemWords = { COLD: 'Colder than it likes', DRY: 'Drier than it likes' }

/** In a plant's details. What's wrong shows before it's opened, because a warning is never folded away. */
export function RoomAir({ plant }: { plant: Plant }) {
  const air = plant.placement?.location?.air
  if (!air) return null
  const { temperature, humidity } = air
  const guide = plant.guide && place[plant.guide]
  const problems = plant.guide ? airProblems(plant.guide, air) : []
  const now = [
    temperature && readingWords('TEMPERATURE', temperature.now),
    humidity && readingWords('HUMIDITY', humidity.now),
  ].filter(Boolean)
  return (
    <Fold
      as="h3"
      title="Its room"
      value={
        <>
          {now.join('\u00a0· ')}
          {problems.map((problem) => (
            <span key={problem} className="block font-semibold text-ink">
              {' '}
              {problemWords[problem]}
            </span>
          ))}
        </>
      }
    >
      <ul className="grid gap-3">
        {temperature && (
          <li>
            <span className="block font-semibold">
              {readingWords('TEMPERATURE', temperature.now)} at the last reading
            </span>
            <span className="block text-muted">
              {temperature.average === null
                ? "There isn't enough yet for a week's average."
                : `${readingWords('TEMPERATURE', temperature.average)} on average this week${
                    temperature.low === null ? '' : `, ${readingWords('TEMPERATURE', temperature.low)} at its coldest`
                  }.`}
              {guide && problems.includes('COLD') && (
                <> Keep this plant above {degrees(guide.coldest.f)}. Move it somewhere warmer, away from cold windows and drafts.</>
              )}
            </span>
          </li>
        )}
        {humidity && (
          <li>
            <span className="block font-semibold">{readingWords('HUMIDITY', humidity.now)} at the last reading</span>
            <span className="block text-muted">
              {humidity.average === null
                ? "There isn't enough yet for a week's average."
                : `${Math.round(humidity.average)}% on average this week.`}
              {problems.includes('DRY') && ' This plant likes humid air. A humidifier or a more humid room would help.'}
            </span>
          </li>
        )}
      </ul>
    </Fold>
  )
}

const indoors = ({ locations }: Everything) => locations.filter(({ environment }) => environment === 'INDOOR')

/** For its row in Settings. */
export function sensorWords({ links }: Known, everything: Everything): string {
  const broken = links.filter(({ working }) => !working).length
  if (broken > 0) return `${broken} not reading`
  const linked = new Set(links.map(({ locationId }) => locationId)).size
  return linked === 0 ? 'None yet' : `${linked} of ${indoors(everything).length} rooms`
}

/** What a room's sensors say now, and which one is quiet. */
function roomWords({ id, air }: Location, { links }: Known): string {
  const own = links.filter(({ locationId }) => locationId === id)
  if (own.length === 0) return 'Not set'
  const words = (['TEMPERATURE', 'HUMIDITY'] as const).flatMap((kind) => {
    const link = own.find((one) => one.kind === kind)
    if (!link) return []
    const reading = kind === 'TEMPERATURE' ? air?.temperature : air?.humidity
    return reading ? [readingWords(kind, reading.now)] : [`${kindWords[kind].toLowerCase()} not reading`]
  })
  const line = words.join('\u00a0· ')
  return line.charAt(0).toUpperCase() + line.slice(1)
}

/** Which of Home Assistant's sensors measure each room. */
export function RoomSensorList(props: {
  everything: Everything
  sensors: Known
  /** Has the newest, after a change or another try. */
  onSensors: (sensors: RoomSensors) => void
  reload: () => Promise<unknown>
  onBack: () => void
}) {
  const { everything, sensors, onSensors, reload, onBack } = props
  const [editing, setEditing] = useState<Location>()
  const [done, setDone] = useState('')
  const [trying, setTrying] = useState(false)
  const rooms = indoors(everything)

  async function tryAgain() {
    setTrying(true)
    await api.roomSensors().then(onSensors, () => {})
    setTrying(false)
  }

  if (editing && sensors.sensors) {
    return (
      <SensorForm
        key={editing.id}
        room={editing}
        sensors={{ ...sensors, sensors: sensors.sensors }}
        onCancel={() => setEditing(undefined)}
        onSubmit={async (input) => {
          onSensors(await api.setRoomSensors(editing.id, input))
          // Already saved, so a list that won't load mustn't look like a failed save.
          await reload().catch(() => {})
          setEditing(undefined)
          setTimeout(() => setDone(`${editing.name} saved.`), 100)
        }}
      />
    )
  }

  return (
    <Sheet key="rooms" title="Room sensors" onLeave={onBack}>
      <div className="-mt-3">
        <p className="text-muted">
          Each plant shows its room's readings, and watering dates change a little in warm, cool, dry or humid rooms.
        </p>
        <p role="status" className="font-semibold wrap-anywhere">
          {done}
        </p>
      </div>
      {!sensors.sensors ? (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>Can't reach Home Assistant, so sensors can't be chosen right now.</p>
          {/* Not disabled while it tries, because that would lose the focus. */}
          <Button onClick={() => trying || void tryAgain()}>{trying ? 'Trying…' : 'Try again'}</Button>
        </div>
      ) : rooms.length === 0 ? (
        <p>There are no indoor rooms yet. Add a pot or plant with its room first.</p>
      ) : sensors.sensors.length === 0 && sensors.links.length === 0 ? (
        <p>Home Assistant has no temperature or humidity sensors yet.</p>
      ) : (
        <div className="-mt-2 divide-y divide-line border-b border-line">
          {rooms.map((room) => (
            <GoRow
              key={room.id}
              title={room.name}
              value={roomWords(room, sensors)}
              onClick={() => {
                setDone('')
                setEditing(room)
              }}
            />
          ))}
        </div>
      )}
      <SheetActions>
        <Button className="ml-auto" onClick={onBack}>
          Back
        </Button>
      </SheetActions>
    </Sheet>
  )
}

function SensorForm(props: {
  room: Location
  sensors: { sensors: NonNullable<Known['sensors']>; links: Known['links'] }
  onSubmit: (input: RoomSensorsInput) => Promise<void>
  onCancel: () => void
}) {
  const { room, sensors, onSubmit, onCancel } = props
  const read = (data: FormData, name: string) => String(data.get(name) ?? '') || null
  return (
    <Form
      title={room.name}
      submit="Save"
      onCancel={onCancel}
      onSubmit={(data) => onSubmit({ temperature: read(data, 'temperature'), humidity: read(data, 'humidity') })}
    >
      <p>Pick sensors in this room, or the closest to it. Leave out any in a fridge or right by a heater.</p>
      {(['TEMPERATURE', 'HUMIDITY'] as const).map((kind) => (
        <SensorField key={kind} kind={kind} room={room} {...sensors} />
      ))}
    </Form>
  )
}

function SensorField(props: {
  kind: ReadingKind
  room: Location
  sensors: NonNullable<Known['sensors']>
  links: Known['links']
}) {
  const { kind, room, sensors, links } = props
  const chosen = links.find((link) => link.locationId === room.id && link.kind === kind)?.sensorId ?? ''
  const inRoom = (name: string) => name.toLowerCase().includes(room.name.toLowerCase())
  const options = sensors
    .filter((one) => one.kind === kind)
    .sort((a, b) => Number(inRoom(b.name)) - Number(inRoom(a.name)) || a.name.localeCompare(b.name, 'en'))
  const twice = (name: string) => options.filter((one) => one.name === name).length > 1
  return (
    <SelectField label={kindWords[kind]} name={kind.toLowerCase()} defaultValue={chosen}>
      <option value="">None</option>
      {chosen && !options.some(({ id }) => id === chosen) && (
        <option value={chosen}>{chosen}, not in Home Assistant any more</option>
      )}
      {options.map(({ id, name, now }) => (
        <option key={id} value={id}>
          {[twice(name) ? `${name}, ${id}` : name, now === null ? 'not working' : readingWords(kind, now)].join(': ')}
        </option>
      ))}
    </SelectField>
  )
}
