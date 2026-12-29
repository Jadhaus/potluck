import type { ContainerDetail, Location, Plant, PlantDetail } from '@potluck/shared'
import request from 'supertest'
import { afterAll, beforeEach, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { Sensor, Sensors } from '../src/home-assistant/client.js'
import { readRooms } from '../src/home-assistant/rooms.js'
import { createDatabase } from '../src/lib/database.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000)
const read = (state: string) => (Number.isFinite(Number(state)) ? Number(state) : null)

/** What Home Assistant says. Each sensor has said the same all week. */
let said: Record<string, { kind: Sensor['kind']; now: number | null; readAt?: Date }>
let reachable: boolean
const sensors: Sensors = {
  all: async () => {
    if (!reachable) throw new Error('no answer')
    return Object.entries(said).map(([id, { kind, now, readAt = new Date() }]) => ({ id, name: id, kind, now, readAt, read }))
  },
  since: async (ids, from) => new Map(ids.map((id) => [id, [{ state: String(said[id]!.now), at: from }]])),
}
const api = request(createApp({ database, sensors }))

let room: Location
let plantId: string
beforeEach(async () => {
  await database.$executeRaw`TRUNCATE "Location", "Container", "Plant", "Home", "Person", "RoomSensor" CASCADE`
  reachable = true
  said = {
    'sensor.warm': { kind: 'TEMPERATURE', now: 26 },
    'sensor.normal': { kind: 'TEMPERATURE', now: 21 },
    'sensor.dry': { kind: 'HUMIDITY', now: 30 },
  }
  room = await post<Location>('/locations', { name: 'Kitchen', environment: 'INDOOR' })
  const { id } = await post<ContainerDetail>('/containers', { type: 'POT', locationId: room.id })
  const to = { kind: 'CONTAINER', containerId: id }
  const on = daysAgo(60).toISOString().slice(0, 10)
  plantId = (await post<PlantDetail>('/plants', { species: 'Golden pothos', guide: 'golden-pothos', to, on })).id
})
afterAll(() => database.$disconnect())

async function post<T>(path: string, body: object) {
  const res = await api.post(`/api${path}`).send(body)
  expect(res.status, JSON.stringify(res.body)).toBe(201)
  return res.body as T
}
const link = (temperature: string | null, humidity: string | null, id = room.id) =>
  api.put(`/api/locations/${id}/sensors`).send({ temperature, humidity })
const plant = async () => (await api.get(`/api/plants/${plantId}`)).body as Plant
const rules = async () => (await plant()).fit?.by.map(({ rule }) => rule) ?? []

it('changes the wait for a warm, dry room, and says why', async () => {
  expect((await plant()).schedule.WATER).toMatchObject({ days: 10 })
  await link('sensor.warm', 'sensor.dry').expect(200)
  expect(await rules()).toEqual(['AIR_WARM', 'AIR_DRY'])
  const { schedule, placement } = await plant()
  expect(schedule.WATER).toMatchObject({ days: 8 })
  expect((await api.get('/api/locations')).body).toMatchObject([{ air: { temperature: { now: 26 } } }])
  expect(placement?.location?.air).toMatchObject({ temperature: { now: 26, level: 'HIGH' }, humidity: { level: 'LOW' } })
})

it('changes nothing for a room like most, or a number someone set', async () => {
  await link('sensor.normal', null).expect(200)
  expect(await rules()).toEqual([])
  await link('sensor.warm', null).expect(200)
  const own = { days: 12, winterDays: null, pausesInWinter: false }
  await api.patch(`/api/plants/${plantId}/schedule`).send({ WATER: own }).expect(200)
  expect((await plant()).schedule.WATER).toEqual(own)
})

it('stops counting a sensor that has gone quiet for a day', async () => {
  await link('sensor.warm', null).expect(200)
  said['sensor.warm']!.readAt = daysAgo(2)
  await readRooms(database, sensors)
  expect(await rules()).toEqual([])
  expect((await plant()).placement?.location).not.toHaveProperty('air')
  expect((await api.get('/api/room-sensors')).body.links).toMatchObject([{ sensorId: 'sensor.warm', working: false }])
})

it('keeps the last reading while Home Assistant cannot be reached', async () => {
  await link('sensor.warm', null).expect(200)
  reachable = false
  await expect(readRooms(database, sensors)).rejects.toThrow()
  expect(await rules()).toEqual(['AIR_WARM'])
  expect((await api.get('/api/room-sensors')).body.sensors).toBeNull()
  await link('sensor.normal', null).expect(503)
  // Taking one away doesn't need it.
  await link(null, null).expect(200)
  expect(await rules()).toEqual([])
})

it('refuses the wrong kind of sensor, an unknown one and a place outdoors', async () => {
  expect((await link('sensor.dry', null).expect(409)).body.field).toBe('temperature')
  await link('sensor.gone', null).expect(409)
  await link('light.kitchen', null).expect(400)
  await link('sensor.warm', null, 'nowhere').expect(404)
  const yard = await post<Location>('/locations', { name: 'Yard', environment: 'OUTDOOR' })
  await link('sensor.warm', null, yard.id).expect(409)
  expect(await database.roomSensor.count()).toBe(0)
})

it('offers nothing without Home Assistant', async () => {
  const without = request(createApp({ database }))
  expect((await without.get('/api/room-sensors').expect(200)).body).toBeNull()
  await without.put(`/api/locations/${room.id}/sensors`).send({ temperature: null, humidity: null }).expect(409)
})
