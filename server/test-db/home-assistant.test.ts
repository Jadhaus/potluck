import type { ContainerDetail, Location, PlantDetail } from '@potluck/shared'
import request from 'supertest'
import { afterAll, beforeEach, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { TodoItem, TodoList } from '../src/home-assistant/client.js'
import { syncList } from '../src/home-assistant/list.js'
import { createDatabase } from '../src/lib/database.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const api = request(createApp({ database }))
const inDays = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

/** The list as Home Assistant keeps it. */
let items: TodoItem[]
let made: number
const list: TodoList = {
  read: async () => items.map((item) => ({ ...item })),
  add: async (item) => void items.push({ id: `uid-${++made}`, ...item, done: false }),
  change: async (id, changes) => void Object.assign(items.find((item) => item.id === id)!, changes),
  remove: async (ids) => {
    items = items.filter(({ id }) => !ids.includes(id))
  },
}
const sync = (day = inDays(0)) => syncList(database, list, day)
const titles = () => items.map(({ title, done }) => (done ? `✓ ${title}` : title))
const item = (title: string) => items.find((one) => one.title === title)!

beforeEach(async () => {
  items = []
  made = 0
  await database.$executeRaw`TRUNCATE "Location", "Container", "Plant", "Home", "Person", "ListItem" CASCADE`
})
afterAll(() => database.$disconnect())

async function post<T>(path: string, body: object) {
  const res = await api.post(`/api${path}`).send(body)
  expect(res.status, JSON.stringify(res.body)).toBe(201)
  return res.body as T
}
const water = (containerId: string, on = inDays(0)) =>
  post('/care', { to: [{ kind: 'CONTAINER', containerId }], kinds: ['WATER'], on })
async function potted(nickname: string, every = 4, ago = 4) {
  const room = await post<Location>('/locations', { name: `${nickname}'s room`, environment: 'INDOOR' })
  const { id } = await post<ContainerDetail>('/containers', { type: 'POT', locationId: room.id })
  const plant = await post<PlantDetail>('/plants', { nickname, to: { kind: 'CONTAINER', containerId: id }, on: inDays(-60) })
  const numbers = { days: every, winterDays: null, pausesInWinter: false }
  await api.patch(`/api/plants/${plant.id}/schedule`).send({ WATER: numbers }).expect(200)
  await water(id, inDays(-ago))
  return id
}
const care = async (id: string) => (await api.get(`/api/containers/${id}`)).body.care as ContainerDetail['care']

it('lists only what is due, once', async () => {
  await potted('Fern')
  await potted('Cactus', 40)
  await sync()
  await sync()
  expect(items).toMatchObject([{ title: 'Water Fern', notes: "Fern's room.", done: false }])
})

it('logs what is ticked off once, and takes it back when unticked', async () => {
  const pot = await potted('Fern')
  await sync()
  item('Water Fern').done = true
  await sync()
  await sync()
  expect(await care(pot)).toMatchObject([{ kind: 'WATER', on: inDays(0), by: null, inHomeAssistant: true }, {}])
  expect(await care(pot)).toHaveLength(2)
  expect(titles()).toEqual(['✓ Water Fern'])

  item('Water Fern').done = false
  await sync()
  expect(await care(pot)).toHaveLength(1)
  expect(titles()).toEqual(['Water Fern'])
})

it('clears away what was ticked the day before', async () => {
  await potted('Fern')
  await sync()
  item('Water Fern').done = true
  await sync()
  await sync(inDays(1))
  expect(items).toEqual([])
  expect(await database.listItem.count()).toBe(0)
})

it('takes off what was done in Potluck, and brings it back when that is undone', async () => {
  const pot = await potted('Fern')
  await sync()
  const [entry] = await water(pot) as { id: string }[]
  await sync()
  expect(items).toEqual([])
  await api.delete(`/api/care/${entry!.id}`).expect(200)
  await sync()
  expect(titles()).toEqual(['Water Fern'])
})

it('unticks it when its care is undone in Potluck', async () => {
  const pot = await potted('Fern')
  await sync()
  item('Water Fern').done = true
  await sync()
  await api.delete(`/api/care/${(await care(pot))[0]!.id}`).expect(200)
  await sync()
  await sync()
  expect(titles()).toEqual(['Water Fern'])
  expect(await care(pot)).toHaveLength(1)
})

it('never logs twice when both places say so', async () => {
  const pot = await potted('Fern')
  await sync()
  await water(pot)
  item('Water Fern').done = true
  await sync()
  expect(await care(pot)).toHaveLength(2)
  // Unticking takes back only what ticking logged.
  item('Water Fern').done = false
  await sync()
  expect(await care(pot)).toHaveLength(2)
})

it('puts back what was deleted while it is still due, without logging it', async () => {
  const pot = await potted('Fern')
  await sync()
  items = []
  await sync()
  expect(titles()).toEqual(['Water Fern'])
  expect(await care(pot)).toHaveLength(1)
})

it('leaves other items alone, and finds its own again after a restored backup', async () => {
  await potted('Fern')
  items.push({ id: 'theirs', title: 'Buy milk', notes: '', done: false }, { id: 'done', title: 'Water Fern', notes: '', done: true })
  await sync()
  await database.listItem.deleteMany()
  await sync()
  expect(titles()).toEqual(['Buy milk', '✓ Water Fern', 'Water Fern'])
})

it('tells two plants with one name apart by the room, and follows a new name', async () => {
  const [one, two] = [await potted('Ivy'), await potted('Ivy ')]
  await sync()
  expect(items).toHaveLength(2)
  await api.patch(`/api/containers/${one}`).send({ name: 'Blue pot' }).expect(200)
  await sync()
  expect(titles().toSorted()).toEqual(['Water Blue pot', 'Water Ivy'])
  item('Water Blue pot').done = true
  await sync()
  expect(await care(one)).toHaveLength(2)
  expect(await care(two)).toHaveLength(1)
})

it('asks to feel the soil first when it was still damp', async () => {
  const pot = await potted('Fern', 4, 6)
  await post(`/containers/${pot}/soil-checks`, { soil: 'DAMP', on: inDays(-1) })
  await sync()
  expect(items).toMatchObject([{ title: 'Water Fern', notes: "Fern's room. The soil was still damp last time." }])
})
