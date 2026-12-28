import type { CareEntry, ContainerDetail, PlantDetail } from '@potluck/shared'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const app = createApp({ database })
const api = request(app)

beforeEach(() => database.$executeRaw`TRUNCATE "Location", "Container", "Plant", "Home" CASCADE`)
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

describe('fixes mistakes', () => {
  const water = { kind: 'WATER', locationId: null }
  const correct = (plant: string, stay: string, body: object) =>
    api.patch(`/api/plants/${plant}/stays/${stay}`).send(body)
  const historyOf = async (id: string) => (await get<PlantDetail>(`/plants/${id}`)).history
  const days = (history: PlantDetail['history']) =>
    history.map((stay) => [stay.container?.name ?? stay.kind, stay.startedOn, stay.endedOn])

  /** In A from January, B from March and C from May. */
  async function moved(
    third = 'C',
    dates: [string, string, string] = ['2026-01-01', '2026-03-01', '2026-05-01'],
  ) {
    const pots: Record<string, ContainerDetail> = {}
    for (const name of ['A', 'B', 'C', 'D']) pots[name] = await addPot({ name })
    const ivy = await addPlant('Ivy', inPot(pots['A']!), dates[0])
    await post(`/plants/${ivy.id}/moves`, { to: inPot(pots['B']!), on: dates[1] })
    await post(`/plants/${ivy.id}/moves`, { to: inPot(pots[third]!), on: dates[2] })
    const [c, b, a] = await historyOf(ivy.id)
    return { ivy, pots, a: a!, b: b!, c: c! }
  }

  it('corrects the first, a middle and the current stay without leaving gaps', async () => {
    const { ivy, pots, a, b, c } = await moved()
    await correct(ivy.id, b.id, { to: inPot(pots['D']!), on: '2026-02-01' }).expect(200)
    await correct(ivy.id, a.id, { to: water, on: '2025-12-01' }).expect(200)
    await correct(ivy.id, c.id, { to: inPot(pots['B']!), on: '2026-06-01' }).expect(200)
    expect(days(await historyOf(ivy.id))).toEqual([
      ['B', '2026-06-01', null],
      ['D', '2026-02-01', '2026-06-01'],
      ['WATER', '2025-12-01', '2026-02-01'],
    ])
  })

  it('corrects one of two moves on the same day', async () => {
    const { ivy, pots, b } = await moved('C', ['2026-01-01', '2026-03-01', '2026-03-01'])
    await correct(ivy.id, b.id, { to: inPot(pots['D']!), on: '2026-03-01' }).expect(200)
    expect(days(await historyOf(ivy.id))).toEqual([
      ['C', '2026-03-01', null],
      ['D', '2026-03-01', '2026-03-01'],
      ['A', '2026-01-01', '2026-03-01'],
    ])
  })

  it('refuses a correction that makes no sense, and changes nothing', async () => {
    const { ivy, pots, a, b } = await moved()
    const before = await historyOf(ivy.id)
    const D = inPot(pots['D']!)
    for (const [stay, body, status, field] of [
      [b.id, { to: inPot(pots['A']!), on: '2026-03-01' }, 409, 'to'],
      [b.id, { to: inPot(pots['C']!), on: '2026-03-01' }, 409, 'to'],
      [b.id, { to: D, on: '2025-12-31' }, 409, 'on'],
      [b.id, { to: D, on: '2026-05-02' }, 409, 'on'],
      [a.id, { to: D, on: '2999-01-01' }, 400, 'on'],
      [b.id, { to: inPot({ id: 'nope' }), on: '2026-03-01' }, 400, 'to'],
      ['nope', { to: D, on: '2026-03-01' }, 404, undefined],
    ] as const) {
      const res = await correct(ivy.id, stay, body)
      expect([res.status, res.body.field]).toEqual([status, field])
    }
    // Another plant's stay is not this plant's to change.
    const fern = await addPlant('Fern', water)
    await correct(fern.id, b.id, { to: D, on: '2026-03-01' }).expect(404)
    await api.delete(`/api/plants/${fern.id}/stays/${b.id}`).expect(404)
    expect(await historyOf(ivy.id)).toEqual(before)
  })

  it('removes a move that never happened', async () => {
    const remove = (plant: string, stay: string) =>
      api.delete(`/api/plants/${plant}/stays/${stay}`)
    const { ivy, a, b, c } = await moved()
    await remove(ivy.id, c.id).expect(200)
    expect(days(await historyOf(ivy.id))).toEqual([
      ['B', '2026-03-01', null],
      ['A', '2026-01-01', '2026-03-01'],
    ])
    await remove(ivy.id, a.id).expect(200)
    expect(days(await historyOf(ivy.id))).toEqual([['B', '2026-03-01', null]])
    await remove(ivy.id, b.id).expect(409)
    expect(await historyOf(ivy.id)).toHaveLength(1)
  })

  it('joins the two halves when a move away and back never happened', async () => {
    const { ivy, b } = await moved('A')
    await api.delete(`/api/plants/${ivy.id}/stays/${b.id}`).expect(200)
    expect(days(await historyOf(ivy.id))).toEqual([['A', '2026-01-01', null]])
  })

  it('removes a plant and its history, and leaves its potmates alone', async () => {
    const { ivy, pots } = await moved()
    const fern = await addPlant('Fern', inPot(pots['C']!))
    await api.delete(`/api/plants/${ivy.id}`).expect(200)
    await api.get(`/api/plants/${ivy.id}`).expect(404)
    expect((await get<ContainerDetail>(`/containers/${pots['A']!.id}`)).history).toEqual([])
    expect(await historyOf(fern.id)).toHaveLength(1)
    await api.delete(`/api/plants/${ivy.id}`).expect(404)
  })

  it('keeps a plant that others were grown from', async () => {
    const [parent, child] = [await addPlant('Ivy', water), await addPlant('Baby', water)]
    await database.plantParent.create({ data: { parentId: parent.id, childId: child.id } })
    await api.delete(`/api/plants/${parent.id}`).expect(409)
    expect(await historyOf(parent.id)).toHaveLength(1)
    await api.delete(`/api/plants/${child.id}`).expect(200)
    await api.delete(`/api/plants/${parent.id}`).expect(200)
  })

  it('removes a pot only when no plant has lived in it', async () => {
    const { pots } = await moved()
    await api.delete(`/api/containers/${pots['A']!.id}`).expect(409)
    await api.delete(`/api/containers/${pots['C']!.id}`).expect(409)
    await api.delete(`/api/containers/${pots['D']!.id}`).expect(200)
    await api.delete(`/api/containers/${pots['D']!.id}`).expect(404)
    expect((await get<ContainerDetail[]>('/containers')).map((pot) => pot.name)).toEqual([
      'A',
      'B',
      'C',
    ])
  })
})

describe('care', () => {
  const water = { kind: 'WATER', locationId: null }
  const onPot = (pot: { id: string }) => ({ kind: 'CONTAINER', containerId: pot.id })
  const onPlant = (plant: { id: string }) => ({ kind: 'PLANT', plantId: plant.id })
  const log = (to: object, kinds: string[], on: string, more = {}, status = 201, field?: string) =>
    post<CareEntry[]>(
      '/care',
      { to: Array.isArray(to) ? to : [to], kinds, on, ...more },
      status,
      field,
    )
  const careOf = async (path: string) =>
    (await get<PlantDetail>(path)).care.map((entry) => [entry.kind, entry.on])

  it('counts one watering for every plant that was in the pot that day', async () => {
    const [a, b] = [await addPot({ name: 'A' }), await addPot({ name: 'B' })]
    const ivy = await addPlant('Ivy', inPot(a))
    const fern = await addPlant('Fern', inPot(a))
    await post(`/plants/${ivy.id}/moves`, { to: inPot(b), on: '2026-03-01' })
    await log(onPot(a), ['WATER'], '2026-02-01')
    await log(onPot(a), ['WATER'], '2026-03-01')
    await log(onPot(a), ['WATER'], '2026-04-01')
    await log(onPot(b), ['WATER', 'FERTILIZE'], '2026-04-02')
    await log(onPlant(ivy), ['PRUNE'], '2026-02-10')

    expect((await careOf(`/plants/${ivy.id}`)).sort()).toEqual([
      ['FERTILIZE', '2026-04-02'],
      ['PRUNE', '2026-02-10'],
      ['WATER', '2026-02-01'],
      ['WATER', '2026-03-01'], // The day it moved counts for both pots.
      ['WATER', '2026-04-02'],
    ])
    expect(await careOf(`/plants/${fern.id}`)).toEqual([
      ['WATER', '2026-04-01'],
      ['WATER', '2026-03-01'],
      ['WATER', '2026-02-01'],
    ])
    expect(await careOf(`/containers/${a.id}`)).toHaveLength(3)
    expect(await database.careEntry.count()).toBe(6)

    // Correcting the move corrects which waterings it got.
    const [stay] = (await get<PlantDetail>(`/plants/${ivy.id}`)).history
    await api
      .patch(`/api/plants/${ivy.id}/stays/${stay!.id}`)
      .send({ to: inPot(b), on: '2026-04-02' })
      .expect(200)
    expect(await careOf(`/plants/${ivy.id}`)).toContainEqual(['WATER', '2026-04-01'])
  })

  it('works out the last watering, so undoing one brings back the one before', async () => {
    const pot = await addPot()
    const last = async () => (await get<ContainerDetail[]>('/containers'))[0]?.lastWatering?.on
    expect(await last()).toBeUndefined()
    const [newest] = await log(onPot(pot), ['WATER'], '2026-03-10')
    await log(onPot(pot), ['WATER'], '2026-03-01') // Backdated.
    await log(onPot(pot), ['ROTATE'], '2026-03-20')
    expect(await last()).toBe('2026-03-10')
    await api.delete(`/api/care/${newest!.id}`).expect(200)
    expect(await last()).toBe('2026-03-01')
    await api.delete(`/api/care/${newest!.id}`).expect(404)
  })

  it("counts an old pot's waterings once a plant has no pot again", async () => {
    const pot = await addPot()
    const cutting = await addPlant('Cutting', water)
    const last = async (path: string) => {
      const found = await get<PlantDetail | PlantDetail[]>(path)
      return (Array.isArray(found) ? found[0] : found)?.lastWatering
    }
    await log(onPlant(cutting), ['WATER'], '2026-01-10')
    await post(`/plants/${cutting.id}/moves`, { to: inPot(pot), on: '2026-02-01' })
    await log(onPot(pot), ['WATER'], '2026-03-01')
    expect(await last('/plants')).toBeNull()
    await post(`/plants/${cutting.id}/moves`, { to: water, on: '2026-04-01' })
    await log(onPot(pot), ['WATER'], '2026-05-01')
    expect(await last('/plants')).toMatchObject({ on: '2026-03-01', container: { id: pot.id } })
    expect(await last(`/plants/${cutting.id}`)).toEqual(await last('/plants'))
  })

  it('still corrects the notes after a corrected move changed where it was that day', async () => {
    const pot = await addPot()
    const cutting = await addPlant('Cutting', water)
    const [entry] = await log(onPlant(cutting), ['WATER'], '2026-02-01')
    const [stay] = (await get<PlantDetail>(`/plants/${cutting.id}`)).history
    await api
      .patch(`/api/plants/${cutting.id}/stays/${stay!.id}`)
      .send({ to: inPot(pot), on: '2026-01-01' })
      .expect(200)
    const patch = (body: object) => api.patch(`/api/care/${entry!.id}`).send(body)
    await patch({ on: '2026-02-01', notes: 'Dry', amountMl: 50 }).expect(200)
    await patch({ on: '2026-02-02' }).expect(409)
  })

  it('keeps the amount and a custom name with the right entry, and corrects them', async () => {
    const pot = await addPot()
    const more = { amountMl: 300, customName: 'Added a stake', notes: 'Dry' }
    await log(onPot(pot), ['WATER', 'CUSTOM'], '2026-03-01', more)
    const { care } = await get<ContainerDetail>(`/containers/${pot.id}`)
    const watered = care.find((entry) => entry.kind === 'WATER')!
    const custom = care.find((entry) => entry.kind === 'CUSTOM')!
    expect(watered).toMatchObject({ amountMl: 300, customName: null, notes: 'Dry' })
    expect(custom).toMatchObject({ amountMl: null, customName: 'Added a stake', notes: 'Dry' })

    const patch = (id: string, body: object) => api.patch(`/api/care/${id}`).send(body)
    const res = await patch(watered.id, { on: '2026-02-01', amountMl: null }).expect(200)
    expect(res.body).toMatchObject({ on: '2026-02-01', amountMl: null, notes: 'Dry' })
    expect((await patch(custom.id, { customName: null }).expect(400)).body.field).toBe('customName')
    await patch(custom.id, { amountMl: 5 }).expect(400)
    await patch(custom.id, { on: '2999-01-01' }).expect(400)
    await patch('nope', { on: '2026-02-01' }).expect(404)
  })

  it('knows what was watered on an earlier day', async () => {
    const [a, b] = [await addPot({ name: 'A' }), await addPot({ name: 'B' })]
    const cutting = await addPlant('Cutting', water)
    const [first] = await log([onPot(a), onPlant(cutting)], ['WATER'], '2026-02-01')
    const seen = [first!.id, (await get<PlantDetail>(`/plants/${cutting.id}`)).care[0]!.id]
    await log(onPot(a), ['WATER'], '2026-02-01', { seen })
    await log(onPot(b), ['FERTILIZE'], '2026-02-01')
    await log([onPot(a), onPot(b)], ['WATER'], '2026-02-10')
    const on = (day: string) => get<string[]>(`/care/watered?on=${day}`)
    expect((await on('2026-02-01')).sort()).toEqual([a.id, cutting.id].sort())
    expect(await on('2026-02-02')).toEqual([])
    await api.get('/api/care/watered?on=soon').expect(400)
  })

  describe('when it was already done that day', () => {
    const day = '2026-02-01'
    const refused = async (to: object[], kinds: string[], more = {}) =>
      (await api.post('/api/care').send({ to, kinds, on: day, ...more }).expect(409)).body.already

    it('refuses a second watering until the person has seen the first', async () => {
      const pot = await addPot()
      const cutting = await addPlant('Cutting', water)
      for (const to of [onPot(pot), onPlant(cutting)]) {
        const [first] = await log(to, ['WATER'], day)
        expect(await refused([to], ['WATER'])).toMatchObject([{ entry: { id: first!.id, on: day } }])
        const [second] = await log(to, ['WATER'], day, { seen: [first!.id] })
        // Someone watered again since, which they haven't seen.
        const [news] = await refused([to], ['WATER'], { seen: [first!.id] })
        expect(news.entry.id).toBe(second!.id)
        await log(to, ['WATER'], '2026-02-02')
      }
    })

    it('counts flushing as watering, checks fertilizer too, and leaves other care alone', async () => {
      const pot = await addPot()
      await log(onPot(pot), ['FLUSH', 'FERTILIZE', 'ROTATE'], day)
      const already = await refused([onPot(pot)], ['WATER', 'FERTILIZE'])
      expect(already.map(({ entry }: { entry: CareEntry }) => entry.kind)).toEqual(['FLUSH', 'FERTILIZE'])
      await log(onPot(pot), ['FLUSH', 'ROTATE'], day)
    })

    it('saves nothing for the room when one pot was already watered', async () => {
      const [a, b] = [await addPot(), await addPot()]
      await log(onPot(a), ['WATER'], day)
      expect(await refused([onPot(a), onPot(b)], ['WATER'])).toMatchObject([{ to: a.id }])
      expect(await careOf(`/containers/${b.id}`)).toEqual([])
    })

    it('lets only one through when two people tap at once', async () => {
      const pots = await Promise.all([1, 2, 3, 4].map(() => addPot()))
      const send = (to: object[]) => api.post('/api/care').send({ to, kinds: ['WATER'], on: day })
      const all = pots.map(onPot)
      const results = await Promise.all([send(all), send(all.toReversed()), send(all)])
      expect(results.map(({ status }) => status).sort()).toEqual([201, 409, 409])
      expect(await database.careEntry.count()).toBe(4)
    })
  })

  it('logs a whole room at once, or none of it', async () => {
    const [a, b] = [await addPot({ name: 'A' }), await addPot({ name: 'B' })]
    const cutting = await addPlant('Cutting', water)
    const ivy = await addPlant('Ivy', inPot(a))
    const room = [onPot(a), onPot(b), onPlant(cutting)]
    const saved = await log(room, ['WATER', 'FERTILIZE'], '2026-02-01')
    expect(saved).toHaveLength(6)
    expect(await careOf(`/containers/${b.id}`)).toHaveLength(2)
    expect(await careOf(`/plants/${cutting.id}`)).toHaveLength(2)

    // One that doesn't fit stops all of it, and is named.
    const all = [...room, onPlant(ivy)]
    const res = await api
      .post('/api/care')
      .send({ to: all, kinds: ['WATER'], on: '2026-02-02' })
      .expect(409)
    expect(res.body.error).toContain('Ivy was in a pot')
    await log([...room, onPot({ id: 'nope' })], ['WATER'], '2026-02-02', {}, 404)
    await log([onPot(a), onPot(a)], ['WATER'], '2026-02-02', {}, 400)
    await log([], ['WATER'], '2026-02-02', {}, 400)
    expect(await database.careEntry.count()).toBe(6)
  })

  it('puts care where it belongs', async () => {
    const pot = await addPot()
    const ivy = await addPlant('Ivy', inPot(pot))
    const cutting = await addPlant('Cutting', water)
    await log(onPlant(ivy), ['WATER'], '2026-02-01', {}, 409, 'on')
    await log(onPot(pot), ['PRUNE'], '2026-02-01', {}, 400, 'kinds')
    await log(onPot(pot), ['CUSTOM'], '2026-02-01', {}, 400, 'customName')
    await log(onPot(pot), ['ROTATE'], '2026-02-01', { amountMl: 5 }, 400, 'amountMl')
    await log(onPot(pot), [], '2026-02-01', {}, 400)
    await log(onPot(pot), ['WATER', 'WATER'], '2026-02-01', {}, 400)
    await log(onPot(pot), ['WATER'], '2999-01-01', {}, 400, 'on')
    await log(onPot({ id: 'nope' }), ['WATER'], '2026-02-01', {}, 404)
    await log(onPlant({ id: 'nope' }), ['PRUNE'], '2026-02-01', {}, 404)
    expect(await database.careEntry.count()).toBe(0)

    // Even from before it was added. Potting it up later leaves its own care alone.
    const [entry] = await log(onPlant(cutting), ['WATER'], '2025-12-01')
    await post(`/plants/${cutting.id}/moves`, { to: inPot(pot), on: '2026-03-01' })
    await log(onPlant(cutting), ['WATER'], '2026-03-01')
    await log(onPlant(cutting), ['WATER'], '2026-03-02', {}, 409, 'on')
    await api.patch(`/api/care/${entry!.id}`).send({ on: '2026-03-02' }).expect(409)
    expect(await careOf(`/plants/${cutting.id}`)).toHaveLength(2)
  })

  it("splits what's ticked in a plant's form between it and the pot it was in that day", async () => {
    const [a, b] = [await addPot({ name: 'A' }), await addPot({ name: 'B' })]
    const ivy = await addPlant('Ivy', inPot(a))
    await post(`/plants/${ivy.id}/moves`, { to: inPot(b), on: '2026-03-01' })
    const both = (on: string, kinds: string[], more = {}, status = 201, field?: string) =>
      log(onPlant(ivy), kinds, on, { withPot: true, ...more }, status, field)

    await both('2026-03-05', ['WATER', 'PRUNE', 'CUSTOM'], { amountMl: 200, customName: 'Staked' })
    expect(await careOf(`/containers/${b.id}`)).toEqual([['WATER', '2026-03-05']])
    expect(await careOf(`/plants/${ivy.id}`)).toHaveLength(3)
    // Its old pot, for a day before it moved. The new one on the day itself.
    await both('2026-02-05', ['FERTILIZE'])
    await both('2026-03-01', ['ROTATE'])
    expect(await careOf(`/containers/${a.id}`)).toEqual([['FERTILIZE', '2026-02-05']])
    expect(await careOf(`/containers/${b.id}`)).toContainEqual(['ROTATE', '2026-03-01'])

    // All or nothing, and a second watering still has to be meant.
    const count = await database.careEntry.count()
    const res = await api
      .post('/api/care')
      .send({ to: [onPlant(ivy)], withPot: true, kinds: ['MIST', 'WATER'], on: '2026-03-05' })
      .expect(409)
    expect(res.body.already).toMatchObject([{ to: b.id, entry: { kind: 'WATER' } }])
    await both('2026-03-05', ['PRUNE', 'WET_POLE'], {}, 409, 'kinds')
    expect(await database.careEntry.count()).toBe(count)
    await both('2026-03-05', ['MIST', 'WATER'], { seen: [res.body.already[0].entry.id] })

    // Without a pot, all of it is the plant's own.
    const cutting = await addPlant('Cutting', water)
    await log(onPlant(cutting), ['WATER', 'PRUNE'], '2026-03-05', { withPot: true })
    expect(await careOf(`/plants/${cutting.id}`)).toHaveLength(2)
  })

  it("goes with a plant or pot added by mistake, and leaves the pot's care", async () => {
    const [used, spare] = [await addPot(), await addPot()]
    const ivy = await addPlant('Ivy', inPot(used))
    await log(onPlant(ivy), ['PRUNE'], '2026-02-01')
    await log(onPot(used), ['WATER'], '2026-02-01')
    await log(onPot(spare), ['WATER'], '2026-02-01')
    await api.delete(`/api/plants/${ivy.id}`).expect(200)
    await api.delete(`/api/containers/${spare.id}`).expect(200)
    expect(await database.careEntry.findMany()).toMatchObject([{ containerId: used.id }])
  })
})

describe('due dates', () => {
  const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10)
  const log = (pot: { id: string }, kinds: string[], on: string) =>
    post<CareEntry[]>('/care', { to: [{ kind: 'CONTAINER', containerId: pot.id }], kinds, on })
  const set = (plant: { id: string }, body: object, status = 200) =>
    api.patch(`/api/plants/${plant.id}/schedule`).send(body).expect(status)
  const every = (days: number, more: object = {}) => ({
    days,
    winterDays: null,
    pausesInWinter: false,
    ...more,
  })
  const next = async (pot: { id: string }) =>
    (await get<ContainerDetail>(`/containers/${pot.id}`)).next

  it('counts from the last watering, so undoing one brings the old date back', async () => {
    const pot = await addPot()
    const ivy = await addPlant('Ivy', inPot(pot))
    expect(await next(pot)).toMatchObject({ water: { on: null, why: 'NO_NUMBER' } })
    await set(ivy, { WATER: every(7) })
    expect(await next(pot)).toMatchObject({
      water: { on: null, why: 'NEVER_DONE' },
      fertilizer: { why: 'NO_NUMBER' },
    })
    await log(pot, ['WATER'], day(9))
    // Flushing soaks the soil, so it counts too. Fresh soil doesn't.
    const [flush] = await log(pot, ['FLUSH'], day(3))
    await log(pot, ['FRESH_SOIL'], day(1))
    expect(await next(pot)).toMatchObject({ water: { on: day(-4), last: day(3), plantId: ivy.id } })
    expect((await get<ContainerDetail[]>('/containers'))[0]).toMatchObject({
      next: { water: { on: day(-4) } },
      lastWatering: { kind: 'FLUSH' },
    })
    expect(await get(`/care/watered?on=${day(3)}`)).toEqual([pot.id])
    await api.delete(`/api/care/${flush!.id}`).expect(200)
    expect(await next(pot)).toMatchObject({ water: { on: day(2) } })
    expect((await get<PlantDetail>(`/plants/${ivy.id}`)).next).toEqual(await next(pot))
  })

  it('follows the plant that needs it first, and takes its last watering along on a move', async () => {
    const [shared, old] = [await addPot({ name: 'Shared' }), await addPot({ name: 'Old' })]
    const cactus = await addPlant('Cactus', inPot(shared))
    const fern = await addPlant('Fern', inPot(old))
    const mystery = await addPlant('Mystery', inPot(shared))
    await set(cactus, { WATER: every(30) })
    await set(fern, { WATER: every(5) })
    await log(shared, ['WATER'], day(20))
    await log(old, ['WATER'], day(4))
    expect(await next(shared)).toMatchObject({ water: { on: day(-10), plantId: cactus.id, uncounted: [mystery.id] },
    })
    await post(`/plants/${fern.id}/moves`, { to: inPot(shared), on: day(2) })
    expect(await next(shared)).toMatchObject({
      water: { on: day(-1), last: day(4), plantId: fern.id },
    })
    expect(await next(old)).toBeNull()
    await log(shared, ['WATER'], day(1))
    expect(await next(shared)).toMatchObject({ water: { on: day(-4), last: day(1) } })
  })

  it('counts the day given for a new plant as its own, and takes it along on a move', async () => {
    const [first, second] = [await addPot({ name: 'First' }), await addPot({ name: 'Second' })]
    const ivy = await addPlant('Ivy', inPot(first), day(1))
    await set(ivy, { WATER: every(7) })
    await log(first, ['WATER'], day(4))
    const detail = (plant: { id: string }) => get<PlantDetail>(`/plants/${plant.id}`)
    expect((await detail(ivy)).care).toMatchObject([{ kind: 'WATER', on: day(4) }])

    // Two plants that start in a pot together share it.
    const potmate = await addPlant('Potmate', inPot(first), day(1))
    expect((await detail(potmate)).care).toMatchObject([{ on: day(4) }])

    // Not for a plant added later, or one that had another home first.
    const fern = await addPlant('Fern', inPot(first), day(0))
    const cactus = await addPlant('Cactus', inPot(second), day(9))
    await set(cactus, { WATER: every(7) })
    await post(`/plants/${cactus.id}/moves`, { to: inPot(first), on: day(1) })
    expect((await detail(fern)).care).toEqual([])
    expect((await detail(cactus)).care).toEqual([])

    await post(`/plants/${ivy.id}/moves`, { to: inPot(second), on: day(0) })
    expect((await detail(ivy)).care).toMatchObject([{ on: day(4), container: { name: 'First' } }])
    expect(await next(second)).toMatchObject({ water: { on: day(-3), last: day(4), plantId: ivy.id } })
    await post(`/plants/${cactus.id}/moves`, { to: inPot(await addPot()), on: day(0) })
    expect((await detail(cactus)).next).toMatchObject({ water: { why: 'NEVER_DONE' } })
  })

  it('keeps a number for water apart from the one for a pot', async () => {
    const cutting = await addPlant('Cutting', { kind: 'WATER', locationId: null }, day(3))
    await set(cutting, { CHANGE_WATER: every(7), WATER: every(10) })
    const detail = () => get<PlantDetail>(`/plants/${cutting.id}`)
    // Counted from the day it went into fresh water.
    expect((await detail()).next).toMatchObject({ water: { on: day(-4) }, fertilizer: null })
    await post('/care', { to: [{ kind: 'PLANT', plantId: cutting.id }], kinds: ['WATER'], on: day(1) })
    expect((await detail()).next).toMatchObject({ water: { on: day(-6) } })
    await post(`/plants/${cutting.id}/moves`, { to: inPot(await addPot()), on: day(0) })
    expect((await detail()).next).toMatchObject({ water: { on: day(-9) } })
  })

  it('puts a job off until a day, and doing it ends that', async () => {
    const pot = await addPot()
    await set(await addPlant('Ivy', inPot(pot)), { WATER: every(7), FERTILIZE: every(7) })
    await log(pot, ['WATER', 'FERTILIZE'], day(9))
    const later = (until: string | null, status = 201, more: object = {}) =>
      post<{ id: string }>('/postponements', { to: inPot(pot), job: 'WATER', on: day(0), until, ...more }, status)
    await later(day(-1))
    const { id } = await later(day(-3))
    // The worked out day stays, so it can still be explained. Only that job waits.
    expect(await next(pot)).toMatchObject({
      water: { on: day(2), postponed: { id, on: day(0), until: day(-3) } },
      fertilizer: { on: day(2), postponed: null },
    })
    expect(await database.postponement.count()).toBe(1)

    const [entry] = await log(pot, ['WATER'], day(0))
    expect(await next(pot)).toMatchObject({ water: { on: day(-7), postponed: null } })
    await api.delete(`/api/care/${entry!.id}`).expect(200)
    expect(await next(pot)).toMatchObject({ water: { postponed: { id } } })
    await api.delete(`/api/postponements/${id}`).expect(200)
    await api.delete(`/api/postponements/${id}`).expect(200)
    expect(await next(pot)).toMatchObject({ water: { on: day(2), postponed: null } })

    await later(day(0), 400)
    await later(null, 400, { on: day(-3) })
    await later(null, 400, { job: 'CHANGE_WATER' })
    await later(null, 404, { to: { kind: 'CONTAINER', containerId: 'nope' } })
  })

  it('skips a job without logging it, for a pot or a plant in water', async () => {
    const pot = await addPot()
    const ivy = await addPlant('Ivy', inPot(pot))
    await set(ivy, { WATER: every(7) })
    await log(pot, ['WATER'], day(9))
    const skip = (to: object, job: string, status = 201) =>
      post('/postponements', { to, job, on: day(0), until: null }, status)
    await skip(inPot(pot), 'WATER')
    expect(await next(pot)).toMatchObject({
      water: { on: day(-7), last: day(0), postponed: { until: null } },
    })
    const detail = await get<ContainerDetail>(`/containers/${pot.id}`)
    expect(detail.care).toHaveLength(1)
    expect(detail.lastWatering).toMatchObject({ on: day(9) })
    // A potted plant's watering belongs to its pot.
    await skip({ kind: 'PLANT', plantId: ivy.id }, 'WATER', 409)

    const cutting = await addPlant('Cutting', { kind: 'WATER', locationId: null }, day(9))
    await set(cutting, { CHANGE_WATER: every(7) })
    await skip({ kind: 'PLANT', plantId: cutting.id }, 'CHANGE_WATER')
    expect((await get<PlantDetail>(`/plants/${cutting.id}`)).next).toMatchObject({
      water: { on: day(-7) },
    })
    // It's only about a pot or plant that's there.
    await api.delete(`/api/plants/${cutting.id}`).expect(200)
    expect(await database.postponement.count()).toBe(1)
  })

  it('gives no dates outdoors', async () => {
    const balcony = await post<{ id: string }>('/locations', { name: 'Balcony', environment: 'OUTDOOR' })
    const pot = await addPot({ locationId: balcony.id })
    await set(await addPlant('Lavender', inPot(pot)), { WATER: every(7) })
    await log(pot, ['WATER'], day(1))
    expect(await next(pot)).toMatchObject({ water: { on: null, why: 'OUTDOORS' } })
    const lilac = await addPlant('Lilac', { kind: 'GROUND', locationId: null })
    const { next: ground } = await get<PlantDetail>(`/plants/${lilac.id}`)
    expect(ground).toMatchObject({ water: { why: 'OUTDOORS' } })
  })

  it('follows the care guide until someone sets their own number or wants no date', async () => {
    const pot = await addPot()
    const ivy = await post<PlantDetail>('/plants', {
      species: 'Epipremnum aureum',
      guide: 'golden-pothos',
      to: inPot(pot),
      on: day(30),
    })
    await api.put('/api/season').send({ kind: 'WINTER' }).expect(200)
    const detail = () => get<PlantDetail>(`/plants/${ivy.id}`)
    expect(ivy).toMatchObject({
      guide: 'golden-pothos',
      schedule: { WATER: every(10, { winterDays: 14 }), FERTILIZE: every(60, { pausesInWinter: true }) },
      follows: { WATER: 'GUIDE', FERTILIZE: 'GUIDE', CHANGE_WATER: null },
      next: { water: { why: 'NEVER_DONE' } },
    })
    await log(pot, ['WATER'], day(4))
    expect(await next(pot)).toMatchObject({ water: { on: day(-10), winterNow: true } })
    // The guide's numbers aren't saved on the plant, so a better guide reaches it.
    expect(await database.schedule.count()).toBe(0)

    await set(ivy, { WATER: every(5), FERTILIZE: 'OFF' })
    expect(await detail()).toMatchObject({
      schedule: { WATER: every(5), FERTILIZE: null },
      follows: { WATER: 'OWN', FERTILIZE: 'OFF' },
      next: { water: { on: day(-1) }, fertilizer: { why: 'NOT_WANTED' } },
    })
    // Someone who wants no date isn't listed as missing one.
    const fern = await addPlant('Fern', inPot(pot))
    await set(fern, { WATER: 'OFF' })
    expect(await next(pot)).toMatchObject({ water: { uncounted: [] } })

    await set(ivy, { WATER: null })
    expect((await detail()).follows).toMatchObject({ WATER: 'GUIDE', FERTILIZE: 'OFF' })
    await api.patch(`/api/plants/${ivy.id}`).send({ guide: null }).expect(200)
    expect(await detail()).toMatchObject({ guide: null, schedule: { WATER: null } })
    await api.patch(`/api/plants/${ivy.id}`).send({ guide: 'nope' }).expect(400)
    await set(ivy, { CHANGE_WATER: 'OFF' }, 400)
  })

  it("fits the guide's watering days to the pot, soil and light, and leaves the rest alone", async () => {
    const room = (name: string) =>
      post<{ id: string }>('/locations', { name, environment: 'INDOOR' })
    const [den, hall] = [await room('Den'), await room('Hall')]
    const low = { window: 'NONE', distance: null, growLightHours: null }
    const pot = await addPot({ material: 'TERRACOTTA', diameterMm: 102, locationId: den.id })
    const ivy = await post<PlantDetail>('/plants', {
      species: 'Epipremnum aureum',
      guide: 'golden-pothos',
      to: inPot(pot),
      on: day(30),
    })
    await api.put('/api/season').send({ kind: 'GROWING' }).expect(200)
    await log(pot, ['WATER', 'FERTILIZE'], day(1))
    const edit = (body: object, status = 200) =>
      api.patch(`/api/containers/${pot.id}`).send(body).expect(status)
    const detail = () => get<PlantDetail>(`/plants/${ivy.id}`)

    // 10 days becomes 6: a small pot, and terracotta. Fertilizer has nothing to do with drying.
    expect(await detail()).toMatchObject({
      schedule: { WATER: every(6, { winterDays: 9 }), FERTILIZE: { days: 60 } },
      follows: { WATER: 'GUIDE' },
      fit: {
        usual: every(10, { winterDays: 14 }),
        by: [{ rule: 'SIZE_SMALL' }, { rule: 'TERRACOTTA' }],
        limited: false,
      },
      next: { water: { on: day(-5), usual: day(-9) }, fertilizer: { on: day(-59), usual: null } },
    })
    // Low light takes it nearly all the way back.
    await edit({ light: low })
    expect(await next(pot)).toMatchObject({ water: { on: day(-9), usual: day(-9) } })
    // Other edits keep the light. Going to another room leaves it behind, unless it's said again.
    await edit({ name: 'Green', locationId: den.id })
    expect(await get(`/containers/${pot.id}`)).toMatchObject({ light: low })
    await edit({ locationId: hall.id })
    expect(await get(`/containers/${pot.id}`)).toMatchObject({ light: null })
    await edit({ locationId: den.id, light: low })
    expect(await get(`/containers/${pot.id}`)).toMatchObject({ light: low })
    await edit({ light: { ...low, window: 'EAST' } }, 400)
    await edit({ light: { ...low, distance: 'NEAR' } }, 400)
    await edit({ light: { ...low, growLightHours: 25 } }, 400)

    // Moving to another pot uses that one's.
    const big = await addPot({ diameterMm: 305, soilMix: 'MOISTURE' })
    await post(`/plants/${ivy.id}/moves`, { to: inPot(big), on: day(0) })
    expect((await detail()).fit).toMatchObject({
      by: [{ rule: 'SIZE_HUGE' }, { rule: 'MIX_MOISTURE' }],
    })
    // Someone's own number is used exactly as it is.
    await set(ivy, { WATER: every(10) })
    expect(await detail()).toMatchObject({
      schedule: { WATER: every(10) },
      fit: null,
      next: { water: { on: day(-9), usual: null } },
    })
  })

  describe('soil checks', () => {
    type Check = { id: string; step: number; askOn: string | null }
    /** A pothos, every 10 days, last watered so long ago. */
    async function pothos(wateredAgo: number) {
      const pot = await addPot()
      const plant = await post<PlantDetail>('/plants', {
        species: 'Epipremnum aureum',
        guide: 'golden-pothos',
        to: inPot(pot),
        on: day(90),
      })
      await api.put('/api/season').send({ kind: 'GROWING' }).expect(200)
      await log(pot, ['WATER'], day(wateredAgo))
      const check = (soil: string, status = 201) =>
        post<Check>(`/containers/${pot.id}/soil-checks`, { soil, on: day(0) }, status)
      const days = async () => (await get<PlantDetail>(`/plants/${plant.id}`)).schedule.WATER?.days
      return { pot, plant, check, days }
    }

    it('waits and lengthens the wait when it is still damp, once for each wait', async () => {
      const { pot, plant, check, days } = await pothos(10)
      await post('/postponements', { to: inPot(pot), job: 'WATER', on: day(0), until: day(-1) })
      const first = await check('DAMP')
      expect(first).toMatchObject({ step: 1, askOn: day(-2) })
      expect(await next(pot)).toMatchObject({
        water: { on: day(-1), usual: day(0), postponed: { id: first.id, until: day(-2), damp: true } },
      })
      expect(await get(`/plants/${plant.id}`)).toMatchObject({ fit: { by: [], learned: 1 }, schedule: { WATER: { days: 11, winterDays: 16 } } })
      expect((await get<ContainerDetail>(`/containers/${pot.id}`)).care).toHaveLength(1)
      // It isn't due by the new wait, and this one has counted.
      expect(await check('DAMP')).toMatchObject({ step: 0, askOn: null })
      expect(await days()).toBe(11)

      await api.delete(`/api/soil-checks/${first.id}`).expect(200)
      expect(await days()).toBe(10)
      expect(await next(pot)).toMatchObject({ water: { on: day(0), postponed: null } })
    })

    it('counts only once when two people tap at once', async () => {
      const { check, days } = await pothos(20)
      const steps = (await Promise.all([check('DAMP'), check('DAMP')])).map(({ step }) => step)
      expect(steps.sort()).toEqual([0, 1])
      expect(await days()).toBe(11)
    })

    it('waters and shortens the wait when it is bone dry in time, and undoes both together', async () => {
      const { pot, check, days } = await pothos(8)
      expect(await check('DRY')).toMatchObject({ step: -1, askOn: null })
      expect(await days()).toBe(9)
      const { lastWatering } = await get<ContainerDetail>(`/containers/${pot.id}`)
      expect(lastWatering).toMatchObject({ kind: 'WATER', on: day(0) })
      // Already watered, so nothing more is saved.
      await check('DRY', 409)
      await api.delete(`/api/care/${lastWatering!.id}`).expect(200)
      expect(await days()).toBe(10)
      expect(await database.soilCheck.count()).toBe(0)
    })

    it('learns nothing from soil that is just right, damp early, or dry because someone was late', async () => {
      for (const [ago, soil] of [[10, 'RIGHT'], [6, 'DAMP'], [12, 'DRY']] as const) {
        const { check, days } = await pothos(ago)
        expect(await check(soil), soil).toMatchObject({ step: 0, askOn: null })
        expect(await days(), soil).toBe(10)
      }
      const { check } = await pothos(11)
      expect(await check('DRY')).toMatchObject({ step: -1 })
    })

    it('starts over when asked, and when the pot, its soil, its guide or its plants change', async () => {
      const learnedPot = async () => {
        const all = await pothos(10)
        await all.check('DAMP')
        expect(await all.days()).toBe(11)
        return all
      }
      const asked = await learnedPot()
      await api.delete(`/api/containers/${asked.pot.id}/soil-checks`).expect(200)
      expect(await asked.days()).toBe(10)

      const edited = await learnedPot()
      const edit = (body: object) => api.patch(`/api/containers/${edited.pot.id}`).send(body).expect(200)
      await edit({ name: 'Green' })
      expect(await edited.days()).toBe(11)
      await edit({ material: 'TERRACOTTA' })
      expect(await edited.days()).toBe(8)

      const repotted = await learnedPot()
      await log(repotted.pot, ['FRESH_SOIL'], day(0))
      expect(await repotted.days()).toBe(10)

      const joined = await learnedPot()
      await addPlant('Fern', inPot(joined.pot), day(0))
      expect(await joined.days()).toBe(10)

      const other = await learnedPot()
      await api.patch(`/api/plants/${other.plant.id}`).send({ guide: 'monstera' }).expect(200)
      expect(await get(`/plants/${other.plant.id}`)).toMatchObject({ fit: null })
      await api.delete('/api/containers/nope/soil-checks').expect(404)
    })

    it("never changes someone's own number, but still asks again", async () => {
      const { pot, plant, check, days } = await pothos(10)
      await set(plant, { WATER: every(10) })
      expect(await check('DAMP')).toMatchObject({ step: 0, askOn: day(-2) })
      expect(await days()).toBe(10)
      expect(await next(pot)).toMatchObject({ water: { on: day(0), postponed: { until: day(-2) } } })
    })

    it('needs a pot with a date', async () => {
      const empty = await addPot()
      await post(`/containers/${empty.id}/soil-checks`, { soil: 'DAMP', on: day(0) }, 409)
      await post('/containers/nope/soil-checks', { soil: 'DAMP', on: day(0) }, 404)
    })
  })

  it('treats a guide entry it does not know as none', async () => {
    const ivy = await addPlant('Ivy', inPot(await addPot()))
    await database.plant.update({ where: { id: ivy.id }, data: { guide: 'from-the-future' } })
    expect(await get<PlantDetail>(`/plants/${ivy.id}`)).toMatchObject({
      guide: null,
      schedule: { WATER: null },
    })
  })

  it('ends winter early for the one plant with new growth', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-12T12:00:00Z') })
    try {
      const [pot, other] = [await addPot(), await addPot()]
      const ivy = await addPlant('Ivy', inPot(pot))
      const fern = await addPlant('Fern', inPot(other))
      const numbers = { WATER: every(7, { winterDays: 14 }), FERTILIZE: every(28, { pausesInWinter: true }) }
      await set(ivy, numbers)
      await set(fern, numbers)
      await log(pot, ['WATER', 'FERTILIZE'], day(1))
      await log(other, ['WATER', 'FERTILIZE'], day(1))
      const say = (growing: boolean | null, status = 200, on = day(0)) =>
        api.put(`/api/plants/${ivy.id}/growth`).send({ on, growing }).expect(status)
      // It would change nothing until Potluck knows when winter is.
      await say(true, 409)
      await api.put('/api/season').send({ kind: 'DAY_LENGTH', latitude: 45 }).expect(200)
      const before = (await next(pot))!
      const growth = async () => (await get<PlantDetail>(`/plants/${ivy.id}`)).growth
      expect(await growth()).toEqual({ answer: null, ask: true })

      await say(true, 400, day(-3))
      await say(true)
      expect(await growth()).toEqual({ answer: { on: day(0), growing: true, askAgain: null }, ask: false })
      expect(await next(pot)).toMatchObject({ water: { on: day(-6), winterNow: false }, fertilizer: { paused: false } })
      expect(await next(other)).toEqual({
        ...before,
        water: { ...before.water, plantId: fern.id },
        fertilizer: { ...before.fertilizer, plantId: fern.id },
      })

      await say(false)
      expect(await growth()).toMatchObject({ answer: { growing: false }, ask: false })
      await say(null)
      expect(await next(pot)).toEqual(before)
      await api.put('/api/plants/nope/growth').send({ on: day(0), growing: true }).expect(404)
    } finally {
      vi.useRealTimers()
    }
  })

  it('asks about winter only when it matters, and changes only what was sent', async () => {
    const pot = await addPot()
    const ivy = await addPlant('Ivy', inPot(pot))
    await log(pot, ['WATER', 'FERTILIZE'], day(1))
    await set(ivy, { WATER: every(7, { winterDays: 14 }) })
    await set(ivy, { FERTILIZE: every(28, { pausesInWinter: true }) })
    expect(await get('/season')).toBeNull()
    expect(await next(pot)).toMatchObject({ water: { why: 'NO_SEASON' }, fertilizer: { why: 'NO_SEASON' } })

    const season = (body: object, status = 200) => api.put('/api/season').send(body).expect(status)
    await season({ kind: 'WINTER' })
    expect(await next(pot)).toMatchObject({ water: { on: day(-13) }, fertilizer: { why: 'PAUSED' } })
    await season({ kind: 'GROWING' })
    expect(await next(pot)).toMatchObject({ water: { on: day(-6) }, fertilizer: { on: day(-27) } })
    await season({ kind: 'DAY_LENGTH', latitude: -34 })
    expect(await get('/season')).toEqual({ kind: 'DAY_LENGTH', latitude: -34 })
    await season({ kind: 'DAY_LENGTH' }, 400)
    await season({ kind: 'DAY_LENGTH', latitude: 91 }, 400)

    await set(ivy, { WATER: null })
    expect((await get<PlantDetail>(`/plants/${ivy.id}`)).schedule).toEqual({
      WATER: null,
      FERTILIZE: every(28, { pausesInWinter: true }),
      CHANGE_WATER: null,
    })
    await set(ivy, { WATER: every(0) }, 400)
    await set(ivy, { WATER: every(7, { pausesInWinter: true }) }, 400)
    await set({ id: 'nope' }, { WATER: every(7) }, 404)
    // Its schedule goes with it.
    await api.delete(`/api/plants/${ivy.id}`).expect(200)
    expect(await database.schedule.count()).toBe(0)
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

  it('contradictory light', async () => {
    const add = (id: string, data: object) =>
      database.container.create({ data: { id, type: 'POT', ...data } })
    await expect(add('a', { window: 'EAST' })).rejects.toThrow()
    await expect(add('b', { windowDistance: 'NEAR' })).rejects.toThrow()
    await expect(add('c', { window: 'NONE', windowDistance: 'NEAR' })).rejects.toThrow()
    await expect(add('d', { growLightHours: 0 })).rejects.toThrow()
    await expect(add('e', { window: 'EAST', windowDistance: 'NEAR' })).resolves.toBeTruthy()
    await expect(add('f', { growLightHours: 12 })).resolves.toBeTruthy()
  })

  it('contradictory care', async () => {
    const pot = await addPot()
    const ivy = await addPlant('Ivy', inPot(pot))
    const add = (id: string, data: object) =>
      database.careEntry.create({ data: { id, kind: 'WATER', doneOn: day, ...data } })

    await expect(add('a', {})).rejects.toThrow()
    await expect(add('b', { containerId: pot.id, plantId: ivy.id })).rejects.toThrow()
    await expect(add('c', { containerId: pot.id, kind: 'PRUNE' })).rejects.toThrow()
    await expect(add('d', { containerId: pot.id, kind: 'ROTATE', amountMl: 5 })).rejects.toThrow()
    await expect(add('e', { containerId: pot.id, kind: 'CUSTOM' })).rejects.toThrow()
    await expect(add('f', { containerId: pot.id })).resolves.toBeTruthy()
  })

  it('contradictory postponements', async () => {
    const { id: containerId } = await database.container.create({ data: { id: 'p', type: 'POT' } })
    const { id: plantId } = await database.plant.create({ data: { id: 'i', nickname: 'Ivy' } })
    const madeOn = new Date('2026-01-02')
    const put = (data: object) =>
      database.postponement.create({ data: { id: 'x', kind: 'WATER', madeOn, ...data } })
    await expect(put({})).rejects.toThrow()
    await expect(put({ containerId, plantId })).rejects.toThrow()
    await expect(put({ plantId })).rejects.toThrow()
    await expect(put({ containerId, until: madeOn })).rejects.toThrow()
  })

  it('contradictory soil checks', async () => {
    const { id: containerId } = await database.container.create({ data: { id: 'p', type: 'POT' } })
    const checkedOn = new Date('2026-01-02')
    const put = (id: string, data: object) =>
      database.soilCheck.create({
        data: { id, containerId, checkedOn, soil: 'DAMP', step: 0, ...data },
      })
    await expect(put('a', { step: 2 })).rejects.toThrow()
    await expect(put('b', { soil: 'DRY' })).rejects.toThrow()
    await expect(put('c', { askOn: checkedOn })).rejects.toThrow()
    await expect(put('d', { step: 1 })).resolves.toBeTruthy()
  })

  it('contradictory schedules and settings', async () => {
    const ivy = await addPlant('Ivy', { kind: 'WATER', locationId: null })
    const add = (data: object) =>
      database.schedule.create({ data: { plantId: ivy.id, kind: 'WATER', days: 7, ...data } })
    await expect(add({ days: 0 })).rejects.toThrow()
    await expect(add({ winterDays: 400 })).rejects.toThrow()
    await expect(add({ pausesInWinter: true })).rejects.toThrow()
    await expect(add({ kind: 'CHANGE_WATER', winterDays: 9 })).rejects.toThrow()
    await expect(add({ kind: 'CHANGE_WATER', days: null })).rejects.toThrow()
    await expect(add({ days: null, winterDays: 9 })).rejects.toThrow()
    await expect(add({ kind: 'FERTILIZE', days: null, pausesInWinter: true })).rejects.toThrow()
    await expect(add({ kind: 'FERTILIZE', days: null })).resolves.toBeTruthy()
    await expect(add({})).resolves.toBeTruthy()
    const home = (data: object) => database.home.create({ data: { season: 'WINTER', ...data } })
    await expect(home({ id: 2 })).rejects.toThrow()
    await expect(home({ latitude: 40 })).rejects.toThrow()
    await expect(home({ season: 'DAY_LENGTH' })).rejects.toThrow()
    await expect(home({})).resolves.toBeTruthy()
  })

  it('a plant that is its own parent', async () => {
    const ivy = await addPlant('Ivy', { kind: 'WATER', locationId: null })
    const link = { childId: ivy.id, parentId: ivy.id }
    await expect(database.plantParent.create({ data: link })).rejects.toThrow()
  })
})
