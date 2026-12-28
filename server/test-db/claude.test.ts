import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { ContainerDetail, PlantDetail } from '@potluck/shared'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { pino } from 'pino'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { cloudflareAccess } from '../src/people/access.js'
import { testDatabaseUrl } from './url.js'

// Uses real signed tokens, because keeping the two sign-ins apart is the point.
const database = createDatabase(testDatabaseUrl())
const team = 'https://example.cloudflareaccess.com'
const pair = await generateKeyPair('RS256')
const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'one', alg: 'RS256' }] })
const url = 'https://claude.example.com/mcp'
const app = createApp({
  database,
  signIn: { ownerEmail: 'kim@example.com', emailOf: cloudflareAccess({ team, audience: 'app', keys }) },
  claude: { url, emailOf: cloudflareAccess({ team, audience: 'claude', keys }) },
})
const token = (email: string, audience: 'app' | 'claude') =>
  new SignJWT({ email })
    .setProtectedHeader({ alg: 'RS256', kid: 'one' })
    .setIssuer(team)
    .setAudience([audience])
    .setExpirationTime('1h')
    .sign(pair.privateKey)
const header = 'cf-access-jwt-assertion'
const as = async (email: string) => request.agent(app).set(header, await token(email, 'app'))

const kim = 'kim@example.com'
const sam = 'sam@example.com'
let server: Server
const clients: Client[] = []

beforeAll(async () => {
  server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
})
beforeEach(async () => {
  await database.$executeRaw`TRUNCATE "Location", "Container", "Plant", "Home", "Person", "Supply" CASCADE`
  await (await as(kim)).patch('/api/me').send({ name: 'Kim' }).expect(200)
  await (await as(kim)).post('/api/people').send({ name: 'Sam', email: sam }).expect(201)
})
afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()))
})
afterAll(async () => {
  server.close()
  await database.$disconnect()
})

const allow = async (email: string, access: string) =>
  (await as(email)).patch('/api/me/claude').send({ access }).expect(200)

/** Connects the way Claude does, with what Cloudflare adds. */
async function connect(email: string) {
  const client = new Client({ name: 'test', version: '0.0.0' })
  clients.push(client)
  const { port } = server.address() as AddressInfo
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), {
      requestInit: { headers: { [header]: await token(email, 'claude') } },
    }),
  )
  return async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args })
    const [first] = result.content as { text: string }[]
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data: any = result.isError ? undefined : JSON.parse(first!.text)
    return { refused: Boolean(result.isError), text: first!.text, data, client }
  }
}

const day = (ago: number) => {
  const date = new Date()
  date.setDate(date.getDate() - ago)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** A pothos in a small terracotta pot, last watered `ago` days ago. */
async function pothos(ago = 60) {
  const agent = await as(kim)
  await agent.put('/api/season').send({ kind: 'GROWING' }).expect(200)
  const { body: room } = await agent.post('/api/locations').send({ name: 'Kitchen', environment: 'INDOOR' })
  const { body: pot } = await agent
    .post('/api/containers')
    .send({ type: 'POT', material: 'TERRACOTTA', diameterMm: 100, locationId: room.id })
  const { body: plant } = await agent.post('/api/plants').send({
    nickname: 'Goldie',
    guide: 'golden-pothos',
    to: { kind: 'CONTAINER', containerId: pot.id },
    on: day(90),
  })
  await agent
    .post('/api/care')
    .send({ to: [{ kind: 'CONTAINER', containerId: pot.id }], kinds: ['WATER'], on: day(ago) })
    .expect(201)
  return { pot: pot as ContainerDetail, plant: plant as PlantDetail, room }
}
const water = (potId: string) => ({ to: [{ kind: 'CONTAINER', containerId: potId }], kinds: ['WATER'] })

const hello = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } },
}
const knock = () => request(app).post('/mcp').set('Accept', 'application/json, text/event-stream')

describe('getting in', () => {
  it('refuses a request with no sign-in', async () => {
    await knock().send(hello).expect(401)
  })

  it("keeps Claude's sign-in out of the app, and the app's out of Claude", async () => {
    await allow(kim, 'CHANGE')
    const forClaude = await token(kim, 'claude')
    for (const path of ['/plants', '/me', '/people', '/me/claude']) {
      await request(app).get(`/api${path}`).set(header, forClaude).expect(401)
    }
    await request(app).patch('/api/me/claude').set(header, forClaude).send({ access: 'CHANGE' }).expect(401)
    await knock().set(header, await token(kim, 'app')).send(hello).expect(401)
  })

  it('is off until that person turns it on, whatever the others chose', async () => {
    await allow(kim, 'CHANGE')
    await knock().set(header, await token(sam, 'claude')).send(hello).expect(403)
    await knock().set(header, await token(kim, 'claude')).send(hello).expect(200)
  })

  it("refuses someone who isn't on the list, and doesn't add them", async () => {
    await knock().set(header, await token('stranger@example.com', 'claude')).send(hello).expect(403)
    expect(await database.person.count()).toBe(2)
  })

  it('stops for someone who was removed, and stays off if they come back', async () => {
    await allow(sam, 'CHANGE')
    const call = await connect(sam)
    const { id } = await database.person.findUniqueOrThrow({ where: { email: sam } })
    await (await as(kim)).delete(`/api/people/${id}`).expect(200)
    await expect(call('get_home')).rejects.toThrow()
    await (await as(kim)).post('/api/people').send({ name: 'Sam', email: sam }).expect(201)
    expect((await (await as(sam)).get('/api/me/claude')).body).toEqual({ access: 'OFF', url })
  })

  it("won't take a form another site could make a browser send", async () => {
    await allow(kim, 'CHANGE')
    const res = await knock().set(header, await token(kim, 'claude')).type('text/plain').send(JSON.stringify(hello))
    expect(res.status).toBe(415)
  })

  it("isn't there when it isn't set up", async () => {
    const { client } = { client: request(createApp({ database })) }
    await client.post('/mcp').send(hello).expect(404)
  })
})

describe('the log', () => {
  it('warns about a real problem, but not about turning down live changes', async () => {
    const warnings: string[] = []
    const logged = createApp({
      database,
      logger: pino({ level: 'warn' }, { write: (line: string) => void warnings.push(line) }),
      claude: { url, emailOf: () => Promise.resolve(kim) },
    })
    await allow(kim, 'READ')
    const version = '2026-07-28'
    const listen = (protocolVersion: string) =>
      request(logged)
        .post('/mcp')
        .set({
          Accept: 'application/json, text/event-stream',
          'mcp-protocol-version': protocolVersion,
          'mcp-method': 'subscriptions/listen',
        })
        .send({
          jsonrpc: '2.0',
          id: 1,
          method: 'subscriptions/listen',
          params: {
            notifications: { toolsListChanged: true },
            _meta: {
              'io.modelcontextprotocol/protocolVersion': protocolVersion,
              'io.modelcontextprotocol/clientInfo': { name: 'test', version: '0' },
              'io.modelcontextprotocol/clientCapabilities': {},
            },
          },
        })

    const { body } = await listen(version)
    expect(body.error.message).toBe('Subscription limit reached')
    expect(warnings).toEqual([])

    await listen('2099-01-01')
    expect(warnings.join()).toContain('Claude request refused')
  })
})

describe('looking', () => {
  it('has no way to change anything', async () => {
    await allow(kim, 'READ')
    const { pot } = await pothos()
    const call = await connect(kim)
    const { client } = await call('get_home')
    const { tools } = await client.listTools()
    expect(tools.map(({ name }) => name)).toEqual(['whats_due', 'find_plants', 'get_plant', 'get_pot', 'suggest_soil', 'get_supplies', 'get_home'])
    expect(tools.every(({ annotations }) => annotations?.readOnlyHint)).toBe(true)
    const before = await database.careEntry.count()
    await call('log_care', water(pot.id)).then(
      ({ refused }) => expect(refused).toBe(true),
      () => {},
    )
    expect(await database.careEntry.count()).toBe(before)
  })

  it('stops making changes as soon as that is taken away', async () => {
    await allow(kim, 'CHANGE')
    const { pot } = await pothos()
    const call = await connect(kim)
    await allow(kim, 'READ')
    const before = await database.careEntry.count()
    await call('log_care', water(pot.id)).catch(() => {})
    expect(await database.careEntry.count()).toBe(before)
  })

  it('says what needs water today, and why', async () => {
    await allow(kim, 'READ')
    const { pot } = await pothos()
    const { data } = await (await connect(kim))('whats_due', { room: 'kitch' })
    const job = data.due.find((one: { job: string }) => one.job === 'WATER')
    expect(job).toMatchObject({ ready: true, potId: pot.id, name: 'Pot with Goldie', room: 'Kitchen', countedFrom: day(60) })
    expect(job.numbersFrom).toContain("Potluck's care guide")
    expect(job.changedBy.map(({ what, effect }: { what: string; effect: string }) => [what, effect])).toEqual([
      ['SIZE_SMALL', 'sooner'],
      ['TERRACOTTA', 'sooner'],
    ])
    expect(job.checkFirst).toMatch(/^Water if /)
  })

  it('finds a plant by part of its name, and never shares an email address', async () => {
    await allow(kim, 'READ')
    const { plant, pot } = await pothos()
    const call = await connect(kim)
    expect((await call('find_plants', { search: 'gold' })).data).toMatchObject([{ potId: pot.id }])
    expect((await call('find_plants', { search: 'fern' })).data).toEqual([])
    expect((await call('get_plant', { plantId: plant.id })).data).toMatchObject({
      safety: { catsAndDogs: { is: 'HARMFUL', from: [expect.stringContaining('https://')] } },
    })
    const all = await Promise.all([
      call('get_plant', { plantId: plant.id }),
      call('get_pot', { potId: pot.id }),
      call('get_home'),
      call('find_plants'),
    ])
    expect(all.map(({ refused }) => refused)).toEqual([false, false, false, false])
    expect(all.map(({ text }) => text).join()).not.toContain('@')
  })
})

describe('making changes', () => {
  it("logs care under the right person's name, marked as Claude's", async () => {
    await allow(kim, 'CHANGE')
    await allow(sam, 'CHANGE')
    const { pot } = await pothos()
    const { data } = await (await connect(sam))('log_care', water(pot.id))
    expect(data.saved).toMatchObject([{ did: 'WATER', on: day(0), by: 'Sam', withClaude: true }])
    const { body } = await (await as(kim)).get(`/api/containers/${pot.id}`)
    expect(body.care[0]).toMatchObject({ by: { name: 'Sam' }, withClaude: true })
    expect(body.care[1]).toMatchObject({ by: { name: 'Kim' }, withClaude: false })
  })

  it('asks before a second watering, and saves it once the person has said so', async () => {
    await allow(sam, 'CHANGE')
    const { pot } = await pothos(0)
    const call = await connect(sam)
    const first = await call('log_care', water(pot.id))
    expect(first.refused).toBe(true)
    expect(first.text).toMatch(/Nothing was saved.*by Kim/)
    const [entry] = await database.careEntry.findMany()
    expect((await call('log_care', { ...water(pot.id), seen: [entry!.id] })).refused).toBe(false)
  })

  it("only takes back that person's own care, logged through Claude", async () => {
    await allow(kim, 'CHANGE')
    await allow(sam, 'CHANGE')
    const { pot } = await pothos()
    const [byHand] = await database.careEntry.findMany()
    const asKim = await connect(kim)
    const asSam = await connect(sam)
    const { data } = await asSam('log_care', water(pot.id))
    const careId = data.saved[0].careId
    expect((await asKim('undo_care', { careId })).refused).toBe(true)
    expect((await asKim('undo_care', { careId: byHand!.id })).refused).toBe(true)
    expect((await asSam('undo_care', { careId })).refused).toBe(false)
    expect(await database.careEntry.findMany()).toMatchObject([{ id: byHand!.id }])
  })

  it("sees and logs a moss pole's own jobs", async () => {
    const { pot } = await pothos(0)
    await allow(kim, 'CHANGE')
    const call = await connect(kim)
    const wet = { ...water(pot.id), kinds: ['WET_POLE'] }
    expect((await call('log_care', wet)).text).toContain('no moss pole')

    const pole = { material: 'MOSS', heightMm: 600, addedOn: day(10) }
    expect((await call('update_pot', { potId: pot.id, pole })).data.saved.pole).toMatchObject(pole)
    const { data } = await call('whats_due')
    expect(data.due).toMatchObject([
      { job: 'WET_POLE', potId: pot.id, ready: true, everyDays: 3, countedFrom: day(10) },
    ])
    expect(data.due[0].numbersFrom).toContain("Potluck's estimate")

    expect((await call('log_care', wet)).data.saved).toMatchObject([{ did: 'WET_POLE', by: 'Kim' }])
    expect((await call('whats_due')).data.due).toEqual([])

    // A plain stake holds no water, so there's nothing to say about wetting it.
    await call('update_pot', { potId: pot.id, pole: { ...pole, material: 'OTHER' } })
    const jobs = (await call('get_pot', { potId: pot.id })).data.next.map(({ job }: { job: string }) => job)
    expect(jobs).toEqual(['WATER', 'FERTILIZE', 'TIE_IN', 'EXTEND_POLE'])
  })

  it('says to check the soil once it was due and still damp, and why', async () => {
    const { pot } = await pothos()
    await allow(kim, 'CHANGE')
    const call = await connect(kim)
    const damp = await call('check_soil', { potId: pot.id, soil: 'DAMP' })
    expect(damp.data).toMatchObject({ wateringLogged: false, waits: 'longer' })
    expect((await call('whats_due')).data.due.map(({ job }: { job: string }) => job)).not.toContain('WATER')

    const [next] = (await call('get_pot', { potId: pot.id })).data.next
    expect(next).toMatchObject({ job: 'CHECK_SOIL', day: damp.data.checkAgainOn })
    expect(next.postponed).toContain('still damp')
    expect(next.soilChecks).toContain('longer, by about 10%')

    // Watering it is logged the same way as any other care.
    expect((await call('check_soil', { potId: pot.id, soil: 'RIGHT' })).data.wateringLogged).toBe(true)
    const { data } = await call('get_pot', { potId: pot.id })
    expect(data.care[0]).toMatchObject({ did: 'WATER', by: 'Kim', withClaude: true })
    expect(data.next[0].job).toBe('WATER')
  })

  it('adds, updates and moves plants and pots, and marks where they lived', async () => {
    await allow(kim, 'CHANGE')
    const { plant, room } = await pothos()
    const call = await connect(kim)
    const { data: added } = await call('add_pot', { type: 'POT', name: 'Blue', locationId: room.id })
    const potId = added.saved.potId
    const to = { kind: 'CONTAINER', containerId: potId }
    expect((await call('add_plant', { species: 'Ficus elastica', to })).refused).toBe(false)
    expect((await call('update_pot', { potId, diameterMm: 200 })).data.saved.diameterMm).toBe(200)
    expect((await call('update_plant', { plantId: plant.id, nickname: 'Goldilocks' })).data.saved.name).toBe('Goldilocks')
    expect((await call('move_plant', { plantId: plant.id, to })).refused).toBe(false)
    const { body } = await (await as(kim)).get(`/api/plants/${plant.id}`)
    expect(body.history).toMatchObject([{ withClaude: true, container: { id: potId } }, { withClaude: false }])
  })

  it('explains what is wrong with a change, and saves nothing', async () => {
    await allow(kim, 'CHANGE')
    const { pot } = await pothos()
    const call = await connect(kim)
    const before = await database.careEntry.count()
    const wrongKind = await call('log_care', { ...water(pot.id), kinds: ['PRUNE'] })
    expect(wrongKind).toMatchObject({ refused: true, text: 'That care is for one plant, not a whole pot.' })
    const future = await call('log_care', { ...water(pot.id), on: day(-5) })
    expect(future).toMatchObject({ refused: true, text: "The date can't be in the future." })
    expect(await database.careEntry.count()).toBe(before)
  })

  it('follows a cutting from its parent to a pot, and says when one is gone', async () => {
    const { plant } = await pothos()
    await allow(kim, 'CHANGE')
    const call = await connect(kim)
    const added = await call('add_cuttings', {
      parentIds: [plant.id],
      method: 'STEM_CUTTING',
      medium: 'WATER',
      on: day(10),
      count: 2,
      to: { kind: 'NEW', together: true, locationId: null },
    })
    const [one, two] = added.data.saved
    expect(one.saved).toMatchObject({ name: 'Goldie cutting', grownFrom: [{ name: 'Goldie' }], cutting: { medium: 'WATER' } })
    const { data: jar } = await call('get_pot', { potId: one.livesIn.container.id })
    expect(jar.next).toMatchObject([{ job: 'CHANGE_WATER', numbersFrom: expect.stringMatching(/^What it's growing roots in/) }])

    await call('update_cutting', { plantId: one.saved.plantId, rootedOn: day(2) })
    const { data: pot } = await call('add_pot', { type: 'POT' })
    const potted = await call('pot_up_cutting', {
      plantId: one.saved.plantId,
      to: { kind: 'CONTAINER', containerId: pot.saved.potId },
      watered: true,
    })
    expect(potted.data.saved.cutting).toMatchObject({ rootedOn: day(2), pottedOn: day(0) })
    const [watering] = await database.careEntry.findMany({ where: { containerId: pot.saved.potId }, include: { doneBy: true } })
    expect(watering).toMatchObject({ source: 'ASSISTANT', doneBy: { name: 'Kim' } })

    const gone = await call('end_plant', { plantId: two.saved.plantId, how: 'DIED', cause: 'TOO_COLD' })
    expect(gone.data.saved.gone).toEqual({ how: 'DIED', on: day(0), cause: 'TOO_COLD', notes: null })
    expect((await call('find_plants', { search: 'cutting 2' })).data).toEqual([])
  })
})

describe('soil', () => {
  it('suggests a mix with amounts, and saves what went in', async () => {
    await allow(kim, 'CHANGE')
    const { pot, plant } = await pothos()
    const call = await connect(kim)
    const { data } = await call('suggest_soil', { potId: pot.id })
    expect(data.suggested).toMatchObject({ soilMix: 'MOISTURE', forPlantId: plant.id, changedBecause: ['SMALL_POROUS'] })
    const { parts } = data.mixes.find(({ soilMix }: { soilMix: string }) => soilMix === 'MOISTURE')
    expect(parts[0]).toMatchObject({ name: 'Potting mix', parts: 2, ml: expect.any(Number) })

    // One entry however it's written, and notes stay unless new ones are sent.
    const coir = { name: 'Coir', kind: 'SOIL', level: 'LOW', notes: 'Bricks' }
    await call('set_supply', coir)
    await call('set_supply', { name: 'coir', kind: 'SOIL', level: 'OUT' })
    expect((await call('get_supplies')).data.supplies).toMatchObject([{ ...coir, level: 'OUT' }])
    const again = (await call('suggest_soil', { potId: pot.id })).data
    const moist = again.mixes.find(({ soilMix }: { soilMix: string }) => soilMix === 'MOISTURE')
    expect(moist.parts.map(({ stock }: { stock: string | null }) => stock)).toEqual([null, 'OUT', null])

    const { data: after } = await call('new_soil', { potId: pot.id, soilMix: 'MOISTURE', recipeId: null, on: day(1) })
    expect(after.saved).toMatchObject({ potId: pot.id, soilMix: 'MOISTURE', recipe: null })
    expect((await call('get_pot', { potId: pot.id })).data.care[0]).toMatchObject({ on: day(1), withClaude: true })
  })
})
