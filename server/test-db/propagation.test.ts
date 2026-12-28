import type { CareEntry, ContainerDetail, Plant, PlantDetail } from '@potluck/shared'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const api = request(createApp({ database }))

beforeEach(async () => {
  await database.$executeRaw`TRUNCATE "Location", "Container", "Plant", "Home" CASCADE`
  await api.put('/api/season').send({ kind: 'GROWING' }).expect(200)
})
afterAll(() => database.$disconnect())

async function send<T>(
  method: 'post' | 'patch' | 'put' | 'delete',
  path: string,
  body: object = {},
  status = method === 'post' ? 201 : 200,
  field?: string,
): Promise<T> {
  const res = await api[method](`/api${path}`).send(body)
  expect(res.body.error ?? '', path).toEqual(status < 400 ? '' : expect.any(String))
  expect(res.status, path).toBe(status)
  if (field) expect(res.body.field, path).toBe(field)
  return res.body
}
const get = async <T>(path: string): Promise<T> => (await api.get(`/api${path}`).expect(200)).body
const addPot = (body: object = {}) => send<ContainerDetail>('post', '/containers', { type: 'POT', ...body })
const inPot = (pot: { id: string }) => ({ kind: 'CONTAINER', containerId: pot.id })
const plantNow = (id: string) => get<PlantDetail>(`/plants/${id}`)

const water = { kind: 'WATER', locationId: null }
const together = { kind: 'NEW', together: true, locationId: null }
const apart = { ...together, together: false }

const addParent = async (body: object = {}) =>
  send<PlantDetail>('post', '/plants', {
    nickname: 'Goldie',
    species: 'Epipremnum aureum',
    guide: 'golden-pothos',
    to: inPot(await addPot()),
    on: '2026-01-01',
    ...body,
  })
const cut = (body: object = {}, status?: number, field?: string) =>
  send<PlantDetail[]>(
    'post',
    '/cuttings',
    { parentIds: [], method: 'STEM_CUTTING', medium: 'WATER', on: '2026-06-01', count: 1, to: water, ...body },
    status,
    field,
  )
const oneCutting = async (body: object = {}) => {
  const [cutting] = await cut({ parentIds: [(await addParent()).id], ...body })
  return cutting!
}
const potUp = (id: string, body: object, status = 200, field?: string) =>
  send<PlantDetail>('post', `/plants/${id}/pot-up`, { watered: true, ...body }, status, field)

describe('adding cuttings', () => {
  it('makes one entry each, with what the parent already says', async () => {
    const parent = await addParent()
    const cuttings = await cut({ parentIds: [parent.id], count: 3, to: together })

    expect(cuttings.map(({ nickname }) => nickname)).toEqual([
      'Goldie cutting',
      'Goldie cutting 2',
      'Goldie cutting 3',
    ])
    for (const cutting of cuttings) {
      expect(cutting).toMatchObject({
        species: 'Epipremnum aureum',
        guide: 'golden-pothos',
        parents: [{ id: parent.id }],
        propagation: { method: 'STEM_CUTTING', medium: 'WATER', startedOn: '2026-06-01', pottedOn: null },
        placement: { container: { type: 'GLASS' } },
        ended: null,
      })
    }
    expect(new Set(cuttings.map(({ placement }) => placement?.container?.id)).size).toBe(1)

    const [later] = await cut({ parentIds: [parent.id], method: 'OFFSET' })
    const [another] = await cut({ parentIds: [parent.id] })
    expect([later?.nickname, another?.nickname]).toEqual(['Goldie offset', 'Goldie cutting 4'])
  })

  it('gives each its own pot, or no pot at all in water', async () => {
    const parent = await addParent()
    const potted = await cut({ parentIds: [parent.id], count: 2, medium: 'MOSS', to: apart })
    expect(new Set(potted.map(({ placement }) => placement?.container?.id)).size).toBe(2)
    const pot = await get<ContainerDetail>(`/containers/${potted[0]?.placement?.container?.id}`)
    expect(pot).toMatchObject({ type: 'POT', soilMix: 'MOSS' })

    const wet = await cut({ parentIds: [parent.id], count: 2, to: apart })
    expect(wet.map(({ placement }) => placement?.kind)).toEqual(['WATER', 'WATER'])
  })

  it('takes one that came from somewhere else, and keeps only what two parents share', async () => {
    const [gift] = await cut({ species: 'Hoya carnosa' })
    expect(gift).toMatchObject({ nickname: null, species: 'Hoya carnosa', parents: [] })
    const one = await addParent()
    const two = await addParent({ nickname: 'Neon', species: null })
    const [cross] = await cut({ parentIds: [one.id, two.id], method: 'OTHER' })
    expect(cross).toMatchObject({ nickname: 'Goldie × Neon cutting', species: null, guide: 'golden-pothos' })
  })

  it("refuses what can't be right, and leaves nothing behind", async () => {
    await cut({}, 400, 'nickname')
    await cut({ parentIds: ['nope'] }, 400, 'parentId')
    await cut({ nickname: 'Ivy', on: '2999-01-01' }, 400, 'on')
    await cut({ nickname: 'Ivy', to: { ...together, locationId: 'nope' } }, 400, 'locationId')
    await cut({ nickname: 'Ivy', count: 21 }, 400)
    expect(await get('/plants')).toEqual([])
    expect(await get('/containers')).toEqual([])
  })
})

describe("a cutting's care", () => {
  it('changes the water of a shared jar once, every week from the day it started', async () => {
    const parent = await addParent()
    const [one] = await cut({ parentIds: [parent.id], count: 2, to: together })
    const jar = `/containers/${one?.placement?.container?.id}`
    expect((await get<ContainerDetail>(jar)).next).toMatchObject({
      water: { on: '2026-06-08', last: '2026-06-01', numbers: { days: 7 } },
      fertilizer: null,
    })
    expect((await plantNow(one!.id)).follows).toEqual({
      WATER: null,
      CHANGE_WATER: 'MEDIUM',
      FERTILIZE: 'MEDIUM',
    })

    const to = [{ kind: 'CONTAINER', containerId: one?.placement?.container?.id }]
    await send<CareEntry[]>('post', '/care', { to, kinds: ['WATER'], on: '2026-06-05' })
    expect((await get<ContainerDetail>(jar)).next?.water).toMatchObject({ on: '2026-06-12' })
  })

  it('keeps a damp mix damp, whatever its parent likes, and wants no fertilizer', async () => {
    const cutting = await oneCutting({ medium: 'PERLITE', to: apart })
    expect(cutting.next).toMatchObject({
      water: { on: '2026-06-04', numbers: { days: 3 } },
      fertilizer: { on: null, why: 'NOT_WANTED' },
    })
    expect(cutting.fit).toBeNull()
  })

  it('leaves the pot of a grown plant alone', async () => {
    const parent = await addParent()
    const before = (await plantNow(parent.id)).follows
    const [layer] = await cut({
      parentIds: [parent.id],
      method: 'AIR_LAYER',
      medium: 'MOSS',
      to: inPot(parent.placement!.container!),
    })
    expect(before.WATER).toBe('GUIDE')
    expect((await plantNow(parent.id)).follows).toEqual(before)
    expect((await plantNow(layer!.id)).follows).toEqual(before)
  })

  it('lets someone set their own number, and put the water off', async () => {
    const [one] = await cut({ parentIds: [(await addParent()).id], count: 2, to: together })
    const containerId = one?.placement?.container?.id
    const to = { kind: 'CONTAINER', containerId }
    await send('patch', `/plants/${one?.id}/schedule`, { CHANGE_WATER: { days: 3, winterDays: null, pausesInWinter: false } })
    expect((await get<ContainerDetail>(`/containers/${containerId}`)).next?.water).toMatchObject({
      on: '2026-06-04',
      plantId: one?.id,
    })
    const later = { to, on: '2026-06-04', until: '2026-06-06' }
    await send('post', '/postponements', { ...later, job: 'WATER' }, 409)
    await send('post', '/postponements', { ...later, job: 'CHANGE_WATER' })
    await send('post', `/containers/${containerId}/soil-checks`, { soil: 'DAMP', on: '2026-06-06' }, 409)
  })
})

describe('following one', () => {
  it('goes from start to potted plant without being entered again', async () => {
    const cutting = await oneCutting()
    const path = `/plants/${cutting.id}/propagation`
    await send('patch', path, { rootedOn: '2026-06-20' })
    await send('patch', path, { readyOn: '2026-07-05' })
    await send('patch', `/plants/${cutting.id}/schedule`, { WATER: { days: 2, winterDays: null, pausesInWinter: false } })

    const pot = await addPot({ name: 'Blue pot' })
    const potted = await potUp(cutting.id, { to: inPot(pot), on: '2026-07-10' })
    expect(potted).toMatchObject({
      id: cutting.id,
      propagation: {
        startedOn: '2026-06-01',
        rootedOn: '2026-06-20',
        readyOn: '2026-07-05',
        pottedOn: '2026-07-10',
      },
      placement: { container: { name: 'Blue pot' } },
      history: [{ startedOn: '2026-07-10' }, { kind: 'WATER', endedOn: '2026-07-10' }],
      care: [{ kind: 'WATER', on: '2026-07-10' }],
      follows: { WATER: 'GUIDE', FERTILIZE: 'GUIDE' },
    })
    await potUp(cutting.id, { to: inPot(await addPot()), on: '2026-07-11' }, 409)
  })

  it('waters a shared new pot in once', async () => {
    const [one, two] = await cut({ parentIds: [(await addParent()).id], count: 2, to: together })
    const pot = await addPot()
    await potUp(one!.id, { to: inPot(pot), on: '2026-07-10' })
    await potUp(two!.id, { to: inPot(pot), on: '2026-07-10' })
    expect((await get<ContainerDetail>(`/containers/${pot.id}`)).care).toHaveLength(1)
  })

  it('stays in the pot it rooted in, but never in a jar', async () => {
    const [soil] = await cut({ nickname: 'Ivy', medium: 'SOIL', to: apart })
    const potted = await potUp(soil!.id, { to: null, on: '2026-07-10', watered: false })
    expect(potted).toMatchObject({ propagation: { pottedOn: '2026-07-10' }, care: [] })
    expect(potted.history).toHaveLength(1)

    const [jar] = await cut({ nickname: 'Fern', to: together })
    await potUp(jar!.id, { to: null, on: '2026-07-10' }, 400, 'to')
    await potUp(jar!.id, { to: water, on: '2026-07-10' }, 400, 'to')
  })

  it('counts a plain move out of water as potting up, and undoes and corrects it with the move', async () => {
    const cutting = await oneCutting()
    const jar = await addPot({ type: 'GLASS' })
    const moves = `/plants/${cutting.id}/moves`
    await send('post', moves, { to: inPot(jar), on: '2026-06-10' })
    expect((await plantNow(cutting.id)).propagation?.pottedOn).toBeNull()

    const pot = await addPot()
    const moved = await send<PlantDetail>('post', moves, { to: inPot(pot), on: '2026-07-10' })
    expect(moved.propagation?.pottedOn).toBe('2026-07-10')
    const stay = `/plants/${cutting.id}/stays/${moved.history[0]?.id}`
    await send('patch', stay, { to: inPot(pot), on: '2026-07-08' })
    expect((await plantNow(cutting.id)).propagation?.pottedOn).toBe('2026-07-08')
    await send('delete', stay)
    expect((await plantNow(cutting.id)).propagation?.pottedOn).toBeNull()
  })

  it('turns a plant already in water into a cutting, with its own number kept', async () => {
    const plant = await addParent({ nickname: 'Monty', guide: null, to: water })
    await send('patch', `/plants/${plant.id}/schedule`, { CHANGE_WATER: { days: 5, winterDays: null, pausesInWinter: false } })
    const path = `/plants/${plant.id}/propagation`
    await send('patch', path, { rootedOn: '2026-02-01' }, 400, 'method')
    const parent = await addParent()
    const started = { method: 'STEM_CUTTING', medium: 'WATER', startedOn: '2025-12-20', parentIds: [parent.id] }
    expect(await send('patch', path, started)).toMatchObject({
      propagation: { startedOn: '2025-12-20' },
      parents: [{ id: parent.id }],
      follows: { CHANGE_WATER: 'OWN' },
    })
    await send('delete', path)
    expect(await plantNow(plant.id)).toMatchObject({ propagation: null, parents: [{ id: parent.id }] })
  })

  it('refuses days out of order, and a plant that comes from itself', async () => {
    const parent = await addParent()
    const [child] = await cut({ parentIds: [parent.id] })
    const path = `/plants/${child?.id}/propagation`
    await send('patch', path, { rootedOn: '2026-05-01' }, 409, 'rootedOn')
    await send('patch', path, { readyOn: '2026-05-01' }, 409, 'readyOn')
    await send('patch', path, { rootedOn: '2999-01-01' }, 400, 'rootedOn')
    await potUp(child!.id, { to: inPot(await addPot()), on: '2026-05-01' }, 409, 'on')

    const [grandchild] = await cut({ parentIds: [child!.id] })
    const about = { method: 'DIVISION', medium: 'SOIL', startedOn: '2026-01-01' }
    for (const id of [parent.id, grandchild!.id]) {
      await send('patch', `/plants/${parent.id}/propagation`, { ...about, parentIds: [id] }, 409, 'parentId')
    }
    expect((await plantNow(parent.id)).propagation).toBeNull()
  })
})

describe("a plant's parents", () => {
  it('can be set for any plant, two for a cross, without making it a cutting', async () => {
    const [one, other, seedling] = [
      await addParent(),
      await addParent({ nickname: 'Neon' }),
      await addParent({ nickname: 'Seedling' }),
    ]
    const path = `/plants/${seedling.id}/parents`
    const both = await send<PlantDetail>('put', path, { parentIds: [one.id, other.id] })
    expect(both.parents.map(({ nickname }) => nickname).sort()).toEqual(['Goldie', 'Neon'])
    expect(both.propagation).toBeNull()
    await send('put', `/plants/${one.id}/parents`, { parentIds: [seedling.id] }, 409, 'parentId')
    await send('put', path, { parentIds: [one.id, one.id] }, 400)
    expect((await send<PlantDetail>('put', path, { parentIds: [] })).parents).toEqual([])
  })
})

describe('a plant that is gone', () => {
  it('leaves the lists and its jar, and keeps its history', async () => {
    const parent = await addParent()
    const [one, two] = await cut({ parentIds: [parent.id], count: 2, to: together })
    const ending = `/plants/${one?.id}/ending`
    await send('put', ending, { how: 'DIED', on: '2026-05-01', notes: null }, 409, 'on')
    const gone = await send<PlantDetail>('put', ending, { how: 'DIED', on: '2026-06-20', cause: 'TOO_MUCH_WATER', notes: 'Went soft' })
    expect(gone).toMatchObject({
      ended: { how: 'DIED', on: '2026-06-20', cause: 'TOO_MUCH_WATER', notes: 'Went soft' },
      placement: null,
      history: [{ endedOn: '2026-06-20' }],
      next: null,
    })
    const jar = await get<ContainerDetail>(`/containers/${two?.placement?.container?.id}`)
    expect(jar.plants.map(({ id }) => id)).toEqual([two?.id])
    expect((await get<Plant[]>('/plants')).map(({ id }) => id)).toEqual([parent.id, two?.id])
    expect((await get<Plant[]>('/plants/past')).map(({ id }) => id)).toEqual([one?.id])
    await send('post', `/plants/${one?.id}/moves`, { to: water, on: '2026-07-01' }, 409)
    await potUp(one!.id, { to: inPot(await addPot()), on: '2026-07-01' }, 409)

    // The wrong day or the wrong plant can both be put right.
    await send('put', ending, { how: 'GIVEN_AWAY', on: '2026-06-22', cause: 'PESTS', notes: null }, 400, 'cause')
    const given = await send<PlantDetail>('put', ending, { how: 'GIVEN_AWAY', on: '2026-06-22', notes: null })
    expect(given.ended).toMatchObject({ how: 'GIVEN_AWAY', cause: null })
    expect((await plantNow(one!.id)).history[0]?.endedOn).toBe('2026-06-22')
    expect(await send('delete', ending)).toMatchObject({ ended: null, placement: { endedOn: null } })
    expect(await get('/plants/past')).toEqual([])
  })

  it("can still be a parent, which is why it isn't deleted", async () => {
    const parent = await addParent()
    const [child] = await cut({ parentIds: [parent.id] })
    await send('delete', `/plants/${parent.id}`, {}, 409)
    await send('put', `/plants/${parent.id}/ending`, { how: 'DIED', on: '2026-07-01', notes: null })
    expect((await plantNow(child!.id)).parents).toMatchObject([{ nickname: 'Goldie' }])
  })
})
