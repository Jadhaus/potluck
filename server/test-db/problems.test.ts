import type { ContainerDetail, Location, PlantDetail } from '@potluck/shared'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { needsCare, summaryWords } from '../src/reminders/summary.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const api = request(createApp({ database }))

beforeEach(() => database.$executeRaw`TRUNCATE "Location", "Container", "Plant", "Home" CASCADE`)
afterAll(() => database.$disconnect())

async function send<T = PlantDetail>(method: 'post' | 'put' | 'delete', path: string, body?: object, status = 200) {
  const res = await api[method](`/api${path}`).send(body)
  expect(res.status, `${path} ${JSON.stringify(res.body)}`).toBe(status)
  return res.body as T
}
const plantOf = async (id: string): Promise<PlantDetail> => (await api.get(`/api/plants/${id}`).expect(200)).body

const mites = {
  kind: 'SPIDER_MITES',
  name: null,
  on: '2026-06-01',
  notes: null,
  treatment: 'Soap',
  everyDays: 10,
  times: 2,
  apart: true,
  treated: true,
}
async function home() {
  const room = await send<Location>('post', '/locations', { name: 'Shelf', environment: 'INDOOR' }, 201)
  const pot = await send<ContainerDetail>('post', '/containers', { type: 'POT', locationId: room.id }, 201)
  const add = (nickname: string) =>
    send('post', '/plants', { nickname, to: { kind: 'CONTAINER', containerId: pot.id }, on: '2026-01-01' }, 201)
  return { ivy: await add('Ivy'), fern: await add('Fern') }
}
const infest = async (id: string, more: object = {}) =>
  (await send('post', `/plants/${id}/problems`, { ...mites, ...more }, 201)).problems[0]!

describe('pests and diseases', () => {
  it('follow their treatment until they are gone', async () => {
    const { ivy } = await home()
    const { id, ...found } = await infest(ivy.id)
    expect(found).toMatchObject({
      apart: true,
      treatments: [{ on: '2026-06-01' }],
      next: { job: 'TREAT', on: '2026-06-11' },
    })

    const now = async (plant: Promise<PlantDetail>) => (await plant).problems[0]
    const again = await now(send('post', `/problems/${id}/treatments`, { on: '2026-06-12' }, 201))
    expect(again).toMatchObject({ next: { job: 'CHECK', on: '2026-06-22' } })
    // Two people ticking it off count once.
    const twice = await now(send('post', `/problems/${id}/treatments`, { on: '2026-06-12' }, 201))
    expect(twice?.treatments).toHaveLength(2)

    expect(await now(send('post', `/problems/${id}/still-there`))).toMatchObject({
      times: 3,
      next: { job: 'TREAT', on: '2026-06-22' },
    })
    const undone = await now(send('delete', `/treatments/${again!.treatments[0]!.id}`))
    expect(undone).toMatchObject({ next: { job: 'TREAT', on: '2026-06-11' } })

    await send('put', `/problems/${id}/ending`, { how: 'GONE', on: '2026-05-30' }, 409)
    expect(await now(send('put', `/problems/${id}/ending`, { how: 'GONE', on: '2026-06-20' }))).toMatchObject({
      ended: { how: 'GONE', on: '2026-06-20' },
      next: null,
    })
    await send('post', `/problems/${id}/treatments`, { on: '2026-06-21' }, 409)
    expect(await now(send('delete', `/problems/${id}/ending`))).toMatchObject({ ended: null })

    expect((await send('delete', `/problems/${id}`)).problems).toEqual([])
    await send('delete', `/problems/${id}`, undefined, 404)
  })

  it('give nearby plants that have it too the same treatment, once', async () => {
    const { ivy, fern } = await home()
    const { id } = await infest(ivy.id, { notes: 'On the new leaves' })
    const nearby = { on: '2026-06-02', plantIds: [fern.id, ivy.id] }
    expect((await send('post', `/problems/${id}/nearby`, nearby)).problems).toMatchObject([{ nearbyOn: '2026-06-02' }])
    await send('post', `/problems/${id}/nearby`, nearby)
    expect((await plantOf(fern.id)).problems).toMatchObject([
      { kind: 'SPIDER_MITES', notes: null, treatment: 'Soap', apart: true, next: { job: 'TREAT', on: '2026-06-02' } },
    ])
    expect((await plantOf(ivy.id)).problems).toHaveLength(1)
  })

  it("can't be dated wrong, or named when the name is known", async () => {
    const { ivy } = await home()
    const { id } = await infest(ivy.id)
    await send('put', `/problems/${id}`, { ...mites, treated: undefined, on: '2026-06-05' }, 409)
    await send('post', `/problems/${id}/treatments`, { on: '2026-05-01' }, 409)
    await send('post', `/plants/${ivy.id}/problems`, { ...mites, on: '2999-01-01' }, 400)
    await send('post', `/plants/${ivy.id}/problems`, { ...mites, name: 'Mites' }, 400)
    await send('post', '/plants/nope/problems', mites, 404)
  })

  it('need nothing once the plant is gone', async () => {
    const { ivy } = await home()
    await infest(ivy.id)
    const gone = await send('put', `/plants/${ivy.id}/ending`, { how: 'DIED', on: '2026-06-05', notes: null })
    expect(gone.problems).toMatchObject([{ ended: null, next: null }])
    await send('post', `/plants/${ivy.id}/problems`, mites, 409)
  })

  it('are in the daily reminder by the plant that has it', async () => {
    const { ivy } = await home()
    const { id } = await infest(ivy.id)
    const words = async (day: string) => summaryWords(await needsCare(database, 'anyone', day))
    expect(await words('2026-06-10')).toBeNull()
    expect(await words('2026-06-11')).toEqual({ title: 'Treat Ivy', body: 'Shelf' })
    await send('post', `/problems/${id}/treatments`, { on: '2026-06-11' }, 201)
    expect(await words('2026-06-21')).toEqual({ title: 'Look again at Ivy', body: 'Shelf' })
  })
})
