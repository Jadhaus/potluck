import type { ContainerDetail, Person, Plant } from '@potluck/shared'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { RequestError } from '../src/lib/errors.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const owner = 'owner@example.com'
// Checking the token itself is tested in access.test.ts.
const app = createApp({
  database,
  signIn: {
    ownerEmail: owner,
    emailOf: async (req) => {
      const email = req.get('test-email')
      if (!email) throw new RequestError(401, 'Sign in to see your plants.')
      return email
    },
  },
})
const as = (email: string) => {
  const agent = request.agent(app)
  return agent.set('test-email', email)
}
const invite = async (name: string, email: string): Promise<Person> =>
  (await as(owner).post('/api/people').send({ name, email }).expect(201)).body

beforeEach(
  () => database.$executeRaw`TRUNCATE "Location", "Container", "Plant", "Home", "Person" CASCADE`,
)
afterAll(() => database.$disconnect())

describe('who gets in', () => {
  it('shows nothing to someone who is not signed in, except that the app is up', async () => {
    for (const path of ['/me', '/people', '/plants', '/containers', '/locations', '/season', '/export', '/nope']) {
      await request(app).get(`/api${path}`).expect(401)
    }
    await request(app).post('/api/care').send({}).expect(401)
    await request(app).get('/api/health').expect(200)
  })

  it('refuses someone who can sign in but was never invited', async () => {
    const res = await as('stranger@example.com').get('/api/plants').expect(403)
    expect(res.body.error).toContain('stranger@example.com')
    expect(await database.person.count()).toBe(0)
  })

  it('lets the owner in, once, however many requests come first', async () => {
    const agent = as(owner)
    const answers = await Promise.all(['/me', '/plants', '/people', '/season'].map((path) => agent.get(`/api${path}`)))
    expect(answers.map((res) => res.status)).toEqual([200, 200, 200, 200])
    expect(await database.person.findMany()).toMatchObject([{ email: owner, name: 'owner' }])
  })

  it('shows two people the same plants', async () => {
    await invite('Sam', ' Sam@Example.com ')
    await as(owner).post('/api/containers').send({ type: 'POT', name: 'Shared' }).expect(201)
    const res = await as('sam@example.com').get('/api/containers').expect(200)
    expect(res.body).toMatchObject([{ name: 'Shared' }])
  })
})

describe('the list of people', () => {
  it('refuses an address twice', async () => {
    await invite('Sam', 'sam@example.com')
    const res = await as(owner).post('/api/people').send({ name: 'S', email: 'SAM@example.com' }).expect(409)
    expect(res.body.field).toBe('email')
  })

  it('shuts someone out when removed, and brings the same person back when invited again', async () => {
    const sam = await invite('Sam', 'sam@example.com')
    await as(owner).delete(`/api/people/${sam.id}`).expect(200)
    await as('sam@example.com').get('/api/plants').expect(403)
    expect((await as(owner).get('/api/people')).body).toHaveLength(1)
    expect(await invite('Sammy', 'sam@example.com')).toEqual({ ...sam, name: 'Sammy' })
    await as('sam@example.com').get('/api/plants').expect(200)
  })

  it("can't lose yourself or the owner", async () => {
    const sam = await invite('Sam', 'sam@example.com')
    const { body: me } = await as(owner).get('/api/me')
    await as('sam@example.com').delete(`/api/people/${me.id}`).expect(409)
    await as('sam@example.com').delete(`/api/people/${sam.id}`).expect(409)
  })
})

describe('who did it', () => {
  async function water(potId: string, email: string) {
    const body = { to: [{ kind: 'CONTAINER', containerId: potId }], kinds: ['WATER'], on: '2026-03-01' }
    return (await as(email).post('/api/care').send(body).expect(201)).body[0]
  }

  it('records who logged care, and keeps it after a correction or their removal', async () => {
    const sam = await invite('Sam', 'sam@example.com')
    const { body: pot } = await as(owner).post('/api/containers').send({ type: 'POT' })
    const by = { id: sam.id, name: 'Sam' }
    const entry = await water(pot.id, 'sam@example.com')
    expect(entry.by).toEqual(by)

    const corrected = await as(owner).patch(`/api/care/${entry.id}`).send({ notes: 'A little' }).expect(200)
    expect(corrected.body.by).toEqual(by)
    await as(owner).delete(`/api/people/${sam.id}`).expect(200)
    const detail: ContainerDetail = (await as(owner).get(`/api/containers/${pot.id}`)).body
    expect(detail.care).toMatchObject([{ by }])
    expect(detail.lastWatering).toMatchObject({ by })
  })

  it('keeps care from before accounts, with no name, and lets it be corrected', async () => {
    const { body: pot } = await as(owner).post('/api/containers').send({ type: 'POT' })
    await database.careEntry.create({
      data: { id: 'old', kind: 'WATER', containerId: pot.id, doneOn: new Date('2026-01-05') },
    })
    const detail: ContainerDetail = (await as(owner).get(`/api/containers/${pot.id}`)).body
    expect(detail.care).toMatchObject([{ id: 'old', by: null }])
    const res = await as(owner).patch('/api/care/old').send({ amountMl: 200 }).expect(200)
    expect(res.body).toMatchObject({ amountMl: 200, by: null })
  })
})

describe('whose plants they are', () => {
  const to = { kind: 'WATER', locationId: null }
  const add = async (nickname: string, ownerId?: string): Promise<Plant> =>
    (await as(owner).post('/api/plants').send({ nickname, to, on: '2026-01-01', ownerId }).expect(201)).body
  const owners = async () => {
    const { body } = await as(owner).get('/api/plants').expect(200)
    return Object.fromEntries((body as Plant[]).map((plant) => [plant.nickname, plant.owner?.name ?? null]))
  }

  it('starts shared, and can be given to someone and back', async () => {
    const sam = await invite('Sam', 'sam@example.com')
    const fern = await add('Fern')
    expect(fern.owner).toBeNull()
    expect((await add('Ivy', sam.id)).owner).toEqual({ id: sam.id, name: 'Sam' })
    const edit = (ownerId: string | null) =>
      as('sam@example.com').patch(`/api/plants/${fern.id}`).send({ ownerId })
    await edit(sam.id).expect(200)
    expect(await owners()).toEqual({ Fern: 'Sam', Ivy: 'Sam' })
    await edit(null).expect(200)
    expect(await owners()).toEqual({ Fern: null, Ivy: 'Sam' })
    const res = await edit('nobody').expect(400)
    expect(res.body.field).toBe('ownerId')
  })

  it("claims many at once, and never lets go of someone else's", async () => {
    const sam = await invite('Sam', 'sam@example.com')
    const fern = await add('Fern')
    const ivy = await add('Ivy')
    const basil = await add('Basil', sam.id)
    const change = (add: string[], remove: string[]) =>
      as(owner).patch('/api/me/plants').send({ add, remove }).expect(200)
    await change([fern.id, ivy.id], [])
    expect(await owners()).toEqual({ Fern: 'owner', Ivy: 'owner', Basil: 'Sam' })
    await change([], [ivy.id, basil.id])
    expect(await owners()).toEqual({ Fern: 'owner', Ivy: null, Basil: 'Sam' })
  })

  it('lets anyone log care for any plant', async () => {
    const sam = await invite('Sam', 'sam@example.com')
    const { body: me } = await as(owner).get('/api/me')
    const fern = await add('Fern', me.id)
    const body = { to: [{ kind: 'PLANT', plantId: fern.id }], kinds: ['WATER'], on: '2026-03-01' }
    const res = await as('sam@example.com').post('/api/care').send(body).expect(201)
    expect(res.body[0].by).toEqual({ id: sam.id, name: 'Sam' })
  })

  it("shares someone's plants while they're removed, and gives them back after", async () => {
    const sam = await invite('Sam', 'sam@example.com')
    const fern = await add('Fern', sam.id)
    await as(owner).delete(`/api/people/${sam.id}`).expect(200)
    expect(await owners()).toEqual({ Fern: null })
    await as(owner).patch(`/api/plants/${fern.id}`).send({ ownerId: sam.id }).expect(400)
    await invite('Sam', 'sam@example.com')
    expect(await owners()).toEqual({ Fern: 'Sam' })
  })
})

describe('without sign-in', () => {
  it('works as before, with nobody to name and no list to change', async () => {
    const open = request(createApp({ database }))
    expect((await open.get('/api/me').expect(200)).body).toBeNull()
    await open.get('/api/plants').expect(200)
    await open.get('/api/people').expect(409)
    await open.patch('/api/me/plants').send({ add: [], remove: [] }).expect(409)
    await open.post('/api/people').send({ name: 'Sam', email: 'sam@example.com' }).expect(409)
  })
})
