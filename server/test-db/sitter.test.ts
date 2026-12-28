import type { ContainerDetail, Location, PlantDetail, Sit, Trip } from '@potluck/shared'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Request } from 'express'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { readEverything } from '../src/export/read.js'
import { createDatabase } from '../src/lib/database.js'
import { RequestError } from '../src/lib/errors.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const sitterUrl = 'https://sitter.example.com'
/** Signed in as Robin with this header, and as nobody without it. */
const signIn = {
  ownerEmail: 'robin@example.com',
  emailOf: async (req: Request) => {
    if (req.headers['x-as'] !== 'robin') throw new RequestError(401, 'Sign in.')
    return 'robin@example.com'
  },
}
let api: ReturnType<typeof request>
beforeAll(async () => {
  const clientDir = await mkdtemp(join(tmpdir(), 'client-'))
  await writeFile(join(clientDir, 'index.html'), '<title>Potluck</title>')
  api = request(createApp({ database, signIn, sitterUrl, clientDir }))
})
beforeEach(() => database.$executeRaw`TRUNCATE "Trip", "Location", "Container", "Plant", "Home", "Person" CASCADE`)
afterAll(() => database.$disconnect())

const inDays = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
type Method = 'post' | 'put' | 'patch' | 'delete' | 'get'
async function home<T>(method: Method, path: string, body?: object, status = 200) {
  const res = await api[method](`/api${path}`).set('x-as', 'robin').send(body)
  expect(res.status, `${path} ${JSON.stringify(res.body)}`).toBe(status)
  return res.body as T
}
const visit = (method: Method, path: string, key: string, body?: object) =>
  api[method](path).set('Host', 'sitter.example.com').set('Authorization', `Bearer ${key}`).send(body)

async function potted(nickname: string, every: number, ago: number) {
  const room = await home<Location>('post', '/locations', { name: `${nickname}'s room`, environment: 'INDOOR' }, 201)
  const { id } = await home<ContainerDetail>('post', '/containers', { type: 'POT', locationId: room.id }, 201)
  const to = { kind: 'CONTAINER', containerId: id }
  const plant = await home<PlantDetail>('post', '/plants', { nickname, to, on: inDays(-60) }, 201)
  await home('patch', `/plants/${plant.id}/schedule`, { WATER: { days: every, winterDays: null, pausesInWinter: false } })
  await home('post', '/care', { to: [to], kinds: ['WATER'], on: inDays(-ago), amountMl: 250 }, 201)
  return { potId: id, plantId: plant.id }
}
/** Everyone left yesterday. Fern needs water today, and Cactus not until they're back. */
async function away() {
  const fern = await potted('Fern', 4, 4)
  const cactus = await potted('Cactus', 40, 1)
  await home('put', '/trip', { startsOn: inDays(-1), endsOn: inDays(7) })
  const { id } = await home<Trip>('get', '/trip').then((trip) => trip!)
  const trip = await home<Trip>('put', `/trips/${id}/sitter`, { notes: 'The can is under the sink.' })
  const link = trip.sitter!.link
  expect(link).toMatch(/^https:\/\/sitter\.example\.com\/sit#[\w-]{43}$/)
  return { fern, cactus, tripId: id, key: link.split('#')[1]! }
}

it('shows only what the sitter needs, and lets them tick it off and undo it', async () => {
  const { fern, key } = await away()
  const res = await visit('get', '/api/sit', key)
  expect(res.body).toEqual({
    startsOn: inDays(-1),
    endsOn: inDays(7),
    today: inDays(0),
    notes: 'The can is under the sink.',
    tasks: [
      {
        id: fern.potId,
        job: 'WATER',
        pot: { name: null, type: 'POT', material: null, diameterMm: null },
        room: "Fern's room",
        plants: [{ nickname: 'Fern', species: null, photo: null }],
        when: null,
        amountMl: 250,
        days: [inDays(0), inDays(4)],
        done: null,
      },
    ],
  } satisfies Sit)
  expect(JSON.stringify(res.body)).not.toMatch(/Cactus|[Rr]obin/)
  expect(res.headers).toMatchObject({ 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow' })

  const ticked: Sit = (await visit('post', '/api/sit/done', key, { id: fern.potId })).body
  expect(ticked.tasks).toMatchObject([{ id: fern.potId, days: [inDays(4)], done: expect.any(String) }])
  const pot = await home<ContainerDetail>('get', `/containers/${fern.potId}`)
  expect(pot.care[0]).toMatchObject({ kind: 'WATER', on: inDays(0), by: null, bySitter: true })

  const undone: Sit = (await visit('delete', `/api/sit/done/${ticked.tasks[0]!.done}`, key)).body
  expect(undone.tasks).toMatchObject([{ days: [inDays(0), inDays(4)], done: null }])
})

it('never logs twice, and never says who else watered', async () => {
  const { fern, key } = await away()
  await Promise.all([1, 2].map(() => visit('post', '/api/sit/done', key, { id: fern.potId })))
  expect(await database.careEntry.count({ where: { source: 'SITTER' } })).toBe(1)
  await database.careEntry.deleteMany({ where: { source: 'SITTER' } })

  await home('post', '/care', { to: [{ kind: 'CONTAINER', containerId: fern.potId }], kinds: ['WATER'], on: inDays(0) }, 201)
  const res = await visit('post', '/api/sit/done', key, { id: fern.potId })
  expect(res.status).toBe(200)
  expect(JSON.stringify(res.body)).not.toMatch(/[Rr]obin/)
  expect(await database.careEntry.count({ where: { source: 'SITTER' } })).toBe(0)
})

it("can't touch any other plant or anyone else's care", async () => {
  const { cactus, key } = await away()
  await visit('post', '/api/sit/done', key, { id: cactus.potId })
  expect(await database.careEntry.count({ where: { source: 'SITTER' } })).toBe(0)
  const [entry] = await database.careEntry.findMany({ where: { containerId: cactus.potId } })
  await visit('delete', `/api/sit/done/${entry!.id}`, key)
  expect(await database.careEntry.count({ where: { id: entry!.id } })).toBe(1)
  const photo = await database.photo.create({
    data: { id: 'p1', plantId: cactus.plantId, takenOn: new Date(inDays(-3)), width: 1, height: 1 },
  })
  expect((await visit('get', `/api/sit/photos/${photo.id}`, key)).status).toBe(404)
})

it('gives the same answer for a wrong, old or turned off link', async () => {
  const { tripId, key } = await away()
  const status = async (one: string) => (await visit('get', '/api/sit', one)).status
  expect(await status(key)).toBe(200)
  expect(await status('A'.repeat(43))).toBe(404)
  expect((await api.get('/api/sit').set('Host', 'sitter.example.com')).status).toBe(404)

  await database.trip.update({ where: { id: tripId }, data: { startsOn: new Date(inDays(-9)), endsOn: new Date(inDays(-1)) } })
  expect(await status(key)).toBe(404)
  await database.trip.update({ where: { id: tripId }, data: { endsOn: new Date(inDays(0)) } })
  expect(await status(key)).toBe(200)

  const off = await home<Trip>('delete', `/trips/${tripId}/sitter`)
  expect(off!.sitter).toBeNull()
  expect(await status(key)).toBe(404)
  const again = await home<Trip>('put', `/trips/${tripId}/sitter`, { notes: null })
  expect(again!.sitter!.link).not.toContain(key)
})

it("has nothing else at the sitter's address, even for someone signed in", async () => {
  const { key } = await away()
  for (const path of ['/api/plants', '/api/trip', '/api/health', '/api/export', '/mcp', '/', '/settings']) {
    const res = await visit('get', path, key).set('x-as', 'robin')
    expect(res.status, path).toBe(404)
  }
  const page = await api.get('/sit').set('Host', 'sitter.example.com')
  expect(page.text).toContain('Potluck')
  // And the sitter's way in opens nothing at the home's own address.
  expect((await api.get('/api/sit').set('Authorization', `Bearer ${key}`)).status).toBe(401)
})

it("leaves the link's secret out of the export", async () => {
  const { key } = await away()
  const everything = JSON.stringify(await readEverything(database))
  expect(everything).toContain('The can is under the sink.')
  expect(everything).not.toContain(key)
})
