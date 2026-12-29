import { airLevel, readingKinds, type RoomSensors, type RoomSensorsInput } from '@potluck/shared'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { isWorking } from '../plants/serialize.js'
import type { Change, Sensor, Sensors } from './client.js'

const hourMs = 60 * 60 * 1000
const weekMs = 7 * 24 * hourMs
/** Less than this says more about the last few days than about the room. */
const enoughMs = 3 * 24 * hourMs

/** The average and lowest of what a sensor said. Each reading counts for as long as it lasted. */
export function summarize(changes: Change[], read: Sensor['read'], until: Date) {
  let total = 0
  let known = 0
  let low: number | null = null
  for (const [i, { state, at }] of changes.entries()) {
    const value = read(state)
    if (value === null) continue
    const lasted = Math.max(0, +(changes[i + 1]?.at ?? until) - +at)
    total += value * lasted
    known += lasted
    low = low === null ? value : Math.min(low, value)
  }
  return { average: known >= enoughMs ? total / known : null, low }
}

/** Reads every linked sensor again. One that isn't working keeps its last reading, which gets too old. */
export async function readRooms(database: Database, sensors: Sensors, now = new Date()) {
  const links = await database.roomSensor.findMany()
  if (links.length === 0) return
  const known = new Map((await sensors.all()).map((sensor) => [sensor.id, sensor]))
  const working = links.filter(({ sensorId }) => known.get(sensorId)?.now != null)
  if (working.length === 0) return
  const ids = [...new Set(working.map(({ sensorId }) => sensorId))]
  const week = await sensors.since(ids, new Date(+now - weekMs))
  for (const { locationId, kind, sensorId, level } of working) {
    const sensor = known.get(sensorId)!
    const { average, low } = summarize(week.get(sensorId) ?? [], sensor.read, now)
    await database.roomSensor.updateMany({
      // Not if someone picked another one meanwhile.
      where: { locationId, kind, sensorId },
      data: {
        now: sensor.now,
        average,
        low,
        level: average === null ? null : airLevel(kind, average, level),
        readAt: sensor.readAt,
      },
    })
  }
}

/** What's linked, and what can be. */
export async function roomSensors(database: Database, sensors: Sensors): Promise<RoomSensors> {
  const [links, all] = await Promise.all([database.roomSensor.findMany(), sensors.all().catch(() => null)])
  return {
    sensors: all && all.map(({ id, name, kind, now }) => ({ id, name, kind, now })),
    links: links.map((link) => ({
      locationId: link.locationId,
      kind: link.kind,
      sensorId: link.sensorId,
      working: isWorking(link),
    })),
  }
}

/** Chooses which sensors measure a room, and reads them. */
export async function linkRoom(database: Database, sensors: Sensors, locationId: string, input: RoomSensorsInput) {
  const room = await database.location.findUnique({ where: { id: locationId }, include: { sensors: true } })
  if (!room) throw new RequestError(404, "That location doesn't exist.")
  if (room.environment === 'OUTDOOR') throw new RequestError(409, 'Only rooms indoors use sensors.')
  const chosen = { TEMPERATURE: input.temperature, HUMIDITY: input.humidity }
  const changed = readingKinds.filter(
    (kind) => chosen[kind] !== (room.sensors.find((one) => one.kind === kind)?.sensorId ?? null),
  )
  const added = changed.filter((kind) => chosen[kind])
  if (added.length > 0) {
    const all = await sensors.all().catch(() => {
      throw new RequestError(503, "Can't reach Home Assistant. Try again in a minute.")
    })
    for (const kind of added) {
      if (!all.some((one) => one.id === chosen[kind] && one.kind === kind)) {
        throw new RequestError(409, "Home Assistant doesn't have that sensor any more.", kind.toLowerCase())
      }
    }
  }
  await database.$transaction([
    database.roomSensor.deleteMany({ where: { locationId, kind: { in: changed } } }),
    database.roomSensor.createMany({
      data: added.map((kind) => ({ locationId, kind, sensorId: chosen[kind]! })),
      skipDuplicates: true,
    }),
  ])
  // Already saved, so a failure here only means the readings come with the next round.
  if (added.length > 0) await readRooms(database, sensors).catch(() => {})
}
