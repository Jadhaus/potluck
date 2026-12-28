import type { Container, Person, Plant, Reminder } from '@potluck/shared'
import { pino } from 'pino'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { remind } from '../src/reminders/clock.js'
import type { Message, Outcome, SendPush } from '../src/reminders/push.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const owner = 'owner@example.com'
const sams = 'sam@example.com'

let sent: (Message & { to: string; seconds: number })[]
let outcomes: Record<string, Outcome>
const push: SendPush = async ({ endpoint }, message, _keys, seconds) => {
  const to = endpoint.split('/').at(-1)!
  const outcome = outcomes[to] ?? { result: 'sent' }
  if (outcome.result === 'sent') sent.push({ to, ...message, seconds })
  return outcome
}
const app = createApp({
  database,
  push,
  signIn: { ownerEmail: owner, emailOf: async (req) => req.get('test-email') ?? '' },
})
const as = (email: string) => request.agent(app).set('test-email', email)
const address = (name: string) => `https://web.push.apple.com/${name}`
const turnOn = async (email: string, name: string, at = '09:00', timeZone = 'UTC'): Promise<Reminder> => {
  const device = { endpoint: address(name), keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } }
  return (await as(email).put('/api/reminder').send({ at, timeZone, device }).expect(200)).body
}
/** Well after whatever turning it on just marked as done. */
const day = '2099-06-10'
const at = (time: string, on = day) => remind(database, pino({ level: 'silent' }), push, new Date(`${on}T${time}:00Z`))

async function potOf(nickname: string, options: { ownerId?: string; days?: number; room?: string } = {}) {
  const { ownerId, days = 7, room } = options
  const locationId = room
    ? (await as(owner).post('/api/locations').send({ name: room, environment: 'INDOOR' }).expect(201)).body.id
    : null
  const pot: Container = (await as(owner).post('/api/containers').send({ type: 'POT', locationId }).expect(201)).body
  const to = { kind: 'CONTAINER', containerId: pot.id }
  const plant: Plant = (
    await as(owner).post('/api/plants').send({ nickname, to, on: '2026-01-01', ownerId }).expect(201)
  ).body
  const numbers = { days, winterDays: null, pausesInWinter: false }
  await as(owner).patch(`/api/plants/${plant.id}/schedule`).send({ WATER: numbers }).expect(200)
  await as(owner).post('/api/care').send({ to: [to], kinds: ['WATER'], on: '2026-01-01' }).expect(201)
  return { pot, plant, to }
}

let sam: Person
let me: Person
beforeEach(async () => {
  sent = []
  outcomes = {}
  await database.$executeRaw`TRUNCATE "Location", "Container", "Plant", "Home", "Person", "PushKeys" CASCADE`
  me = (await as(owner).get('/api/me').expect(200)).body
  sam = (await as(owner).post('/api/people').send({ name: 'Sam', email: sams }).expect(201)).body
})
afterAll(() => database.$disconnect())

describe('setting a reminder', () => {
  it('starts off, and keeps one key for this home', async () => {
    const [mine, theirs] = await Promise.all([owner, sams].map((who) => as(who).get('/api/reminder').expect(200)))
    expect(mine!.body).toMatchObject({ at: null, devices: [] })
    expect(theirs!.body.publicKey).toBe(mine!.body.publicKey)
    expect(JSON.stringify(mine!.body)).not.toContain('private')
  })

  it("has one time for all of someone's devices, and shows nobody else's", async () => {
    await turnOn(owner, 'phone')
    expect(await turnOn(owner, 'laptop', '18:30')).toMatchObject({
      at: '18:30',
      devices: [address('phone'), address('laptop')],
    })
    expect((await as(sams).get('/api/reminder')).body).toMatchObject({ at: null, devices: [] })
    await as(sams).delete('/api/reminder/device').send({ endpoint: address('phone') }).expect(200)
    const off = await as(owner).delete('/api/reminder/device').send({ endpoint: address('laptop') }).expect(200)
    expect(off.body.devices).toEqual([address('phone')])
  })

  it('sends a test to that device only, and says when it could not', async () => {
    await turnOn(owner, 'phone')
    await turnOn(owner, 'laptop')
    const test = (who: string) => as(who).post('/api/reminder/test').send({ endpoint: address('phone') })
    await test(owner).expect(200)
    expect(sent).toMatchObject([{ to: 'phone', title: 'Reminders work' }])
    await test(sams).expect(409)
    outcomes = { phone: { result: 'failed', why: '500' } }
    await test(owner).expect(503)
    outcomes = { phone: { result: 'gone' } }
    await test(owner).expect(409)
    expect((await as(owner).get('/api/reminder')).body.devices).toEqual([address('laptop')])
  })

  it('needs sign-in', async () => {
    await request(createApp({ database, push })).get('/api/reminder').expect(409)
  })
})

describe('the daily reminder', () => {
  it('comes once a day, at the time chosen where that person is', async () => {
    await potOf('Fern', { room: 'Kitchen' })
    await turnOn(owner, 'phone', '09:00', 'America/Toronto')
    await at('12:59')
    expect(sent).toEqual([])
    await at('13:00')
    await at('13:01')
    expect(sent).toEqual([{ to: 'phone', title: 'Water Fern', body: 'Kitchen', seconds: 7200 }])
    await at('13:00', '2099-06-11')
    expect(sent).toHaveLength(2)
  })

  it('may be up to two hours late, and never arrives after that', async () => {
    await potOf('Fern')
    await turnOn(owner, 'phone')
    await at('11:00')
    expect(sent).toEqual([])
    await at('10:59')
    expect(sent).toMatchObject([{ seconds: 60 }])
  })

  it('covers their own plants and the shared ones', async () => {
    await potOf('Shared')
    await potOf('Mine', { ownerId: me.id })
    await potOf('Theirs', { ownerId: sam.id })
    await turnOn(owner, 'phone')
    await turnOn(sams, 'sams')
    await at('09:00')
    const bodies = Object.fromEntries(sent.map(({ to, body }) => [to, body]))
    expect(bodies).toEqual({ phone: 'Shared, Mine', sams: 'Shared, Theirs' })
  })

  it('leaves out what someone else did or put off, and says nothing when that was all', async () => {
    const { to } = await potOf('Fern')
    const ivy = await potOf('Ivy')
    await turnOn(owner, 'phone')
    // Care can't be logged for a day this far ahead, so this stands in for it.
    await database.careEntry.create({
      data: { id: 'x', kind: 'WATER', containerId: to.containerId, doneOn: new Date(day), doneById: sam.id },
    })
    await at('09:00')
    expect(sent).toMatchObject([{ title: 'Water Ivy' }])
    await database.postponement.create({
      data: {
        id: 'y',
        kind: 'WATER',
        containerId: ivy.pot.id,
        madeOn: new Date('2099-06-10'),
        until: new Date('2099-06-13'),
      },
    })
    await at('09:00', '2099-06-11')
    expect(sent).toHaveLength(1)
    await at('09:00', '2099-06-13')
    expect(sent).toMatchObject([{}, { title: 'Water Ivy' }])
  })

  it('has one line for a shared pot, and names it once', async () => {
    const { to } = await potOf('Fern', { ownerId: sam.id })
    await as(owner).post('/api/plants').send({ nickname: 'Ivy', to, on: '2026-01-01', ownerId: me.id }).expect(201)
    await turnOn(owner, 'phone')
    await at('09:00')
    expect(sent).toMatchObject([{ title: 'Water Fern and Ivy' }])
  })

  it("includes what a pot's moss pole needs, apart from watering", async () => {
    const { pot, to } = await potOf('Monty')
    const pole = { material: 'MOSS', heightMm: null, addedOn: null }
    await as(owner).patch(`/api/containers/${pot.id}`).send({ pole }).expect(200)
    await as(owner).post('/api/care').send({ to: [to], kinds: ['WET_POLE'], on: '2026-01-01' }).expect(201)
    await turnOn(owner, 'phone')
    await at('09:00')
    expect(sent).toMatchObject([{ title: 'Water Monty, wet the pole' }])
  })

  it('says to check the soil once a pot was due and still damp', async () => {
    const { pot } = await potOf('Blue')
    const today = new Date().toISOString().slice(0, 10)
    await as(owner).post(`/api/containers/${pot.id}/soil-checks`).send({ soil: 'DAMP', on: today }).expect(201)
    await turnOn(owner, 'phone')
    await at('09:00')
    expect(sent).toMatchObject([{ title: 'Check the soil for Blue' }])
  })

  it('tries again when nothing got through, but never twice to someone it reached', async () => {
    await potOf('Fern')
    await turnOn(owner, 'phone')
    await turnOn(owner, 'laptop')
    outcomes = { phone: { result: 'failed', why: '503' }, laptop: { result: 'failed', why: '503' } }
    await at('09:00')
    outcomes = { phone: { result: 'failed', why: '503' } }
    await at('09:01')
    outcomes = {}
    await at('09:02')
    expect(sent).toMatchObject([{ to: 'laptop' }])
  })

  it('stops for someone who is removed', async () => {
    await potOf('Fern')
    await turnOn(sams, 'sams')
    await as(owner).delete(`/api/people/${sam.id}`).expect(200)
    await at('09:00')
    expect(sent).toEqual([])
    expect(await database.device.count()).toBe(0)
  })

  it("doesn't send at once when the time chosen has already gone by today", async () => {
    await potOf('Fern', { days: 1 })
    const now = new Date()
    const today = now.toISOString().slice(0, 10)
    await turnOn(owner, 'phone', '00:00')
    await at('00:00', today)
    expect(sent).toEqual([])
  })
})
