import type { ContainerDetail, Location, PlantDetail, Trip } from '@potluck/shared'
import request from 'supertest'
import { afterAll, beforeEach, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const api = request(createApp({ database }))
beforeEach(() => database.$executeRaw`TRUNCATE "Trip", "Location", "Container", "Plant", "Home" CASCADE`)
afterAll(() => database.$disconnect())

const inDays = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
async function send<T>(method: 'post' | 'put' | 'patch' | 'delete' | 'get', path: string, body?: object, status = 200) {
  const res = await api[method](`/api${path}`).send(body)
  expect(res.status, `${path} ${JSON.stringify(res.body)}`).toBe(status)
  return res.body as T
}
const days = { startsOn: inDays(1), endsOn: inDays(9) }

/** A pot with a plant that needs water every so many days, last watered some days ago. */
async function potted(nickname: string, every: number, ago: number, together?: string) {
  const room = await send<Location>('post', '/locations', { name: nickname, environment: 'INDOOR' }, 201)
  const potId =
    together ?? (await send<ContainerDetail>('post', '/containers', { type: 'POT', locationId: room.id }, 201)).id
  const plant = await send<PlantDetail>(
    'post',
    '/plants',
    { nickname, to: { kind: 'CONTAINER', containerId: potId }, on: inDays(-60) },
    201,
  )
  const numbers = { days: every, winterDays: null, pausesInWinter: false }
  await send('patch', `/plants/${plant.id}/schedule`, { WATER: numbers })
  if (!together) {
    await send('post', '/care', { to: [{ kind: 'CONTAINER', containerId: potId }], kinds: ['WATER'], on: inDays(-ago) }, 201)
  }
  return potId
}

it('lists what to water before leaving and while away', async () => {
  expect(await send('get', '/trip')).toBeNull()
  const due = await potted('Due', 14, 14)
  const thirsty = await potted('Thirsty', 5, 0)
  await potted('Cactus', 40, 1)
  // It shares a pot with one that needs water sooner.
  await potted('Slow', 30, 0, thirsty)
  const trip = await send<Trip>('put', '/trip', days)
  expect(trip).toMatchObject(days)
  expect(trip.waterings.toSorted((a) => (a.id === due ? -1 : 1))).toEqual([
    { id: due, before: 'DUE', away: [] },
    { id: thirsty, before: null, away: [inDays(5)] },
  ])

  await send('post', '/care', { to: [{ kind: 'CONTAINER', containerId: due }], kinds: ['WATER'], on: inDays(0) }, 201)
  expect((await send<Trip>('get', '/trip')).waterings.map(({ id }) => id)).toEqual([thirsty])
})

it('keeps one trip at a time, which can move or be cancelled', async () => {
  const { id } = await send<Trip>('put', '/trip', days)
  const moved = await send<Trip>('put', '/trip', { ...days, endsOn: inDays(12) })
  expect(moved).toMatchObject({ id, endsOn: inDays(12) })
  await send('delete', `/trips/${id}`)
  await send('delete', `/trips/${id}`, undefined, 404)
  expect(await send('get', '/trip')).toBeNull()
})

it('is over the day after they are back', async () => {
  const trip = { id: 'old', startsOn: new Date(inDays(-9)), endsOn: new Date(inDays(-1)) }
  await database.trip.create({ data: trip })
  expect(await send('get', '/trip')).toBeNull()
  // A new one doesn't rewrite it.
  await send('put', '/trip', days)
  expect(await database.trip.count()).toBe(2)
})

it('refuses days that make no sense', async () => {
  const wrong = [
    { startsOn: inDays(4), endsOn: inDays(4) },
    { startsOn: inDays(-9), endsOn: inDays(-2) },
    { startsOn: inDays(1), endsOn: inDays(200) },
  ]
  for (const body of wrong) {
    expect(await send('put', '/trip', body, 400)).toMatchObject({ field: 'endsOn' })
  }
})
