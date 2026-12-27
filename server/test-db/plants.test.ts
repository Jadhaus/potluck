import type { ContainerDetail, PlantDetail } from '@potluck/shared'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const app = createApp({ database })
const api = request(app)

beforeEach(() => database.$executeRaw`TRUNCATE "Location", "Container", "Plant" CASCADE`)
afterAll(() => database.$disconnect())

async function post<T>(path: string, body: object, status = 201, field?: string): Promise<T> {
  const res = await api.post(`/api${path}`).send(body)
  expect(res.body.error ?? '', path).toEqual(status < 400 ? '' : expect.any(String))
  expect(res.status).toBe(status)
  if (field) expect(res.body.field, path).toBe(field)
  return res.body
}
const get = async <T>(path: string): Promise<T> => (await api.get(`/api${path}`).expect(200)).body
const addPot = (body: object = {}) => post<ContainerDetail>('/containers', { type: 'POT', ...body })
const inPot = (pot: { id: string }) => ({ kind: 'CONTAINER', containerId: pot.id })
const addPlant = (nickname: string, to: object, on = '2026-01-01') =>
  post<PlantDetail>('/plants', { nickname, to, on })

describe('containers and plants', () => {
  it('lets two plants share a container', async () => {
    const pot = await addPot()
    await addPlant('Ivy', inPot(pot))
    await addPlant('Fern', inPot(pot))

    const [listed] = await get<ContainerDetail[]>('/containers')
    expect(listed?.plants.map((plant) => plant.nickname).sort()).toEqual(['Fern', 'Ivy'])
  })

  it("keeps the plant's and both containers' history after a repot", async () => {
    const small = await addPot({ name: 'Small' })
    const big = await addPot({ name: 'Big' })
    const ivy = await addPlant('Ivy', inPot(small))
    const moved = await post<PlantDetail>(`/plants/${ivy.id}/moves`, {
      to: inPot(big),
      on: '2026-03-01',
    })

    expect(moved.placement?.container?.name).toBe('Big')
    expect(moved.history).toMatchObject([
      { container: { name: 'Big' }, startedOn: '2026-03-01', endedOn: null },
      { container: { name: 'Small' }, startedOn: '2026-01-01', endedOn: '2026-03-01' },
    ])
    const before = await get<ContainerDetail>(`/containers/${small.id}`)
    expect(before.plants).toEqual([])
    expect(before.history).toMatchObject([
      { plant: { nickname: 'Ivy' }, startedOn: '2026-01-01', endedOn: '2026-03-01' },
    ])
    const after = await get<ContainerDetail>(`/containers/${big.id}`)
    expect(after.plants).toMatchObject([{ nickname: 'Ivy' }])
  })

  it('leaves the other plants behind when one moves out', async () => {
    const pot = await addPot()
    const ivy = await addPlant('Ivy', inPot(pot))
    await addPlant('Fern', inPot(pot))
    await post(`/plants/${ivy.id}/moves`, { to: inPot(await addPot()), on: '2026-03-01' })

    const shared = await get<ContainerDetail>(`/containers/${pot.id}`)
    expect(shared.plants.map((plant) => plant.nickname)).toEqual(['Fern'])
    expect(shared.history).toHaveLength(2)
  })

  it('handles plants with no pot: in water, then in the ground', async () => {
    const garden = await post<{ id: string }>('/locations', {
      name: 'Garden',
      environment: 'OUTDOOR',
    })
    const cutting = await addPlant('Cutting', { kind: 'WATER', locationId: null })
    expect(cutting.placement).toMatchObject({ kind: 'WATER', container: null, location: null })

    const planted = await post<PlantDetail>(`/plants/${cutting.id}/moves`, {
      to: { kind: 'GROUND', locationId: garden.id },
      on: '2026-05-20',
    })
    expect(planted.placement?.location).toMatchObject({ name: 'Garden', environment: 'OUTDOOR' })
  })

  it('moves every plant in a container when the container moves', async () => {
    const shelf = await post<{ id: string }>('/locations', { name: 'Shelf', environment: 'INDOOR' })
    const pot = await addPot({ soil: 'Chunky mix', material: 'TERRACOTTA', diameterMm: 152 })
    const ivy = await addPlant('Ivy', inPot(pot))
    await api.patch(`/api/containers/${pot.id}`).send({ locationId: shelf.id }).expect(200)

    expect((await get<PlantDetail>(`/plants/${ivy.id}`)).placement?.location?.name).toBe('Shelf')
    // Changing one thing leaves the rest alone.
    expect(await get(`/containers/${pot.id}`)).toMatchObject({
      soil: 'Chunky mix',
      material: 'TERRACOTTA',
      diameterMm: 152,
    })
  })
})

describe('refuses', () => {
  it('a move that makes no sense, and changes nothing', async () => {
    const pot = await addPot()
    const other = await addPot()
    const ivy = await addPlant('Ivy', inPot(pot), '2026-02-01')
    const moves = `/plants/${ivy.id}/moves`

    await post(moves, { to: inPot(pot), on: '2026-03-01' }, 409, 'to')
    await post(moves, { to: inPot(other), on: '2026-01-01' }, 409, 'on')
    await post(moves, { to: inPot(other), on: '2999-01-01' }, 400, 'on')
    await post(moves, { to: inPot({ id: 'nope' }), on: '2026-03-01' }, 400, 'to')
    await post('/plants/nope/moves', { to: inPot(other), on: '2026-03-01' }, 404)

    expect(await get(`/plants/${ivy.id}`)).toEqual(ivy)
  })

  it('a plant with no name, and leaves nothing behind', async () => {
    const to = inPot(await addPot())
    await post('/plants', { to, on: '2026-01-01' }, 400, 'nickname')
    await post('/plants', { nickname: '  ', to, on: '2026-01-01' }, 400)
    await post('/plants', { nickname: 'Lost', to: inPot({ id: 'nope' }), on: '2026-01-01' }, 400)
    expect(await get('/plants')).toEqual([])
  })

  it('an edit that removes both names', async () => {
    const ivy = await addPlant('Ivy', { kind: 'WATER', locationId: null })
    await api.patch(`/api/plants/${ivy.id}`).send({ nickname: null }).expect(400)
    await api
      .patch(`/api/plants/${ivy.id}`)
      .send({ nickname: null, species: 'Hedera helix' })
      .expect(200)
  })

  it('a second location with the same name, and fields it does not know', async () => {
    await post('/locations', { name: 'Shelf', environment: 'INDOOR' })
    await post('/locations', { name: 'Shelf', environment: 'INDOOR' }, 409, 'name')
    await post('/containers', { type: 'POT', colour: 'blue' }, 400)
    await api.get('/api/containers/nope').expect(404)
  })

  it('two current places for one plant, even when moved twice at once', async () => {
    const ivy = await addPlant('Ivy', { kind: 'WATER', locationId: null })
    const pots = [await addPot(), await addPot()]
    await Promise.all(
      pots.map((pot) => post(`/plants/${ivy.id}/moves`, { to: inPot(pot), on: '2026-03-01' })),
    )
    const { history } = await get<PlantDetail>(`/plants/${ivy.id}`)
    expect(history).toHaveLength(3)
    expect(history.filter((stay) => stay.endedOn === null)).toHaveLength(1)
  })
})

describe('the database itself refuses', () => {
  const day = new Date('2026-01-01')

  it('contradictory placements', async () => {
    const pot = await addPot()
    const ivy = await addPlant('Ivy', inPot(pot))
    const base = { plantId: ivy.id, startedOn: day, endedOn: day }
    const add = (id: string, data: object) =>
      database.placement.create({ data: { id, kind: 'WATER', ...base, ...data } })

    await expect(add('a', { endedOn: null })).rejects.toThrow()
    await expect(add('b', { endedOn: new Date('2025-01-01') })).rejects.toThrow()
    await expect(add('c', { kind: 'CONTAINER' })).rejects.toThrow()
    await expect(add('d', { containerId: pot.id })).rejects.toThrow()
    await expect(add('e', {})).resolves.toBeTruthy()
  })

  it('a plant that is its own parent', async () => {
    const ivy = await addPlant('Ivy', { kind: 'WATER', locationId: null })
    const link = { childId: ivy.id, parentId: ivy.id }
    await expect(database.plantParent.create({ data: link })).rejects.toThrow()
  })
})
