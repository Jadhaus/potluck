import type { ContainerDetail, Due, PlantDetail } from '@potluck/shared'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const api = request(createApp({ database }))

beforeEach(() => database.$executeRaw`TRUNCATE "Location", "Container", "Plant", "Home" CASCADE`)
afterAll(() => database.$disconnect())

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
async function send<T>(method: 'post' | 'patch', path: string, body: object, status: number): Promise<T> {
  const res = await api[method](`/api${path}`).send(body)
  expect(res.body.error ?? '', path).toEqual(status < 400 ? '' : expect.any(String))
  expect(res.status).toBe(status)
  return res.body
}
const unknown = { material: null, heightMm: null, addedOn: null }
const read = async (pot: { id: string }): Promise<ContainerDetail> =>
  (await api.get(`/api/containers/${pot.id}`).expect(200)).body
const log = (pot: { id: string }, kinds: string[], on = daysAgo(0), status = 201) =>
  send('post', '/care', { to: [{ kind: 'CONTAINER', containerId: pot.id }], kinds, on }, status)
const dayOf = (due: Due | undefined) => due?.on

/** A pot with a plant, and a pole unless it's null. */
async function add(pole: object | null) {
  const pot = await send<ContainerDetail>('post', '/containers', { type: 'POT', pole }, 201)
  const to = { kind: 'CONTAINER', containerId: pot.id }
  const plant = await send<PlantDetail>('post', '/plants', { nickname: 'Monty', to, on: daysAgo(200) }, 201)
  return { pot, plant }
}

describe('a moss pole', () => {
  it('has dates of its own, which watering the pot never changes', async () => {
    await api.put('/api/season').send({ kind: 'GROWING' }).expect(200)
    const { pot, plant } = await add({ material: 'MOSS', heightMm: 610, addedOn: daysAgo(10) })
    await log(pot, ['WATER'])

    const { pole, next } = await read(pot)
    expect(pole).toEqual({
      material: 'MOSS',
      heightMm: 610,
      addedOn: daysAgo(10),
      days: { WET_POLE: 3, TIE_IN: 30, EXTEND_POLE: 90 },
      own: [],
    })
    expect(dayOf(next?.pole?.WET_POLE)).toBe(daysAgo(7))
    expect(dayOf(next?.pole?.TIE_IN)).toBe(daysAgo(-20))
    expect(dayOf(next?.pole?.EXTEND_POLE)).toBe(daysAgo(-80))

    await log(pot, ['WET_POLE'])
    const wet = await read(pot)
    expect(dayOf(wet.next?.pole?.WET_POLE)).toBe(daysAgo(-3))
    expect(wet.next?.water).toEqual(next?.water)
    // The plant shows its pot's.
    expect((await api.get(`/api/plants/${plant.id}`)).body.next).toEqual(wet.next)
  })

  it('has no dates until it was done once, or the day it went in is known', async () => {
    const { pot } = await add(unknown)
    expect((await read(pot)).next?.pole).toEqual({
      WET_POLE: { on: null, why: 'NEVER_DONE' },
      TIE_IN: { on: null, why: 'NEVER_DONE' },
      EXTEND_POLE: { on: null, why: 'NEVER_DONE' },
    })
    await log(pot, ['TIE_IN'])
    expect((await read(pot)).next?.pole).toMatchObject({
      WET_POLE: { on: null },
      TIE_IN: { on: daysAgo(-30) },
    })
  })

  it('pauses tying in and extending in winter, but not wetting', async () => {
    await api.put('/api/season').send({ kind: 'WINTER' }).expect(200)
    const { pot } = await add({ ...unknown, addedOn: daysAgo(40) })
    expect((await read(pot)).next?.pole).toMatchObject({
      WET_POLE: { on: daysAgo(37), paused: false },
      TIE_IN: { on: null, why: 'PAUSED' },
      EXTEND_POLE: { on: null, why: 'PAUSED' },
    })
  })

  it("isn't wetted when nothing on it holds water, unless someone wants that", async () => {
    const { pot } = await add({ material: 'OTHER', heightMm: null, addedOn: daysAgo(1) })
    expect((await read(pot)).next?.pole?.WET_POLE).toEqual({ on: null, why: 'NO_NUMBER' })
    await send('patch', `/containers/${pot.id}/pole-schedule`, { WET_POLE: 5 }, 200)
    expect(dayOf((await read(pot)).next?.pole?.WET_POLE)).toBe(daysAgo(-4))
  })

  it("follows someone's own numbers, and goes back to Potluck's", async () => {
    const { pot } = await add({ ...unknown, addedOn: daysAgo(0) })
    const path = `/containers/${pot.id}/pole-schedule`
    const own = await send<ContainerDetail>('patch', path, { WET_POLE: 7, EXTEND_POLE: 'OFF' }, 200)
    expect(own.pole).toMatchObject({
      days: { WET_POLE: 7, TIE_IN: 30, EXTEND_POLE: null },
      own: ['WET_POLE', 'EXTEND_POLE'],
    })
    expect(own.next?.pole?.EXTEND_POLE).toEqual({ on: null, why: 'NOT_WANTED' })
    // Editing the pole keeps them.
    const taller = { ...unknown, heightMm: 900 }
    expect(await send('patch', `/containers/${pot.id}`, { pole: taller }, 200)).toMatchObject({
      pole: { heightMm: 900, own: ['WET_POLE', 'EXTEND_POLE'] },
    })
    const back = await send<ContainerDetail>('patch', path, { WET_POLE: null, EXTEND_POLE: null }, 200)
    expect(back.pole?.own).toEqual([])
  })

  it('can be put off, then forgets that and its schedule once the pole is gone', async () => {
    const { pot } = await add({ ...unknown, addedOn: daysAgo(10) })
    const to = { kind: 'CONTAINER', containerId: pot.id }
    const later = { to, job: 'WET_POLE', on: daysAgo(0), until: daysAgo(-3) }
    await send('post', '/postponements', later, 201)
    expect((await read(pot)).next?.pole?.WET_POLE).toMatchObject({ postponed: { until: daysAgo(-3) } })
    await send('patch', `/containers/${pot.id}/pole-schedule`, { TIE_IN: 9 }, 200)
    await log(pot, ['EXTEND_POLE'])

    const without = await send<ContainerDetail>('patch', `/containers/${pot.id}`, { pole: null }, 200)
    expect(without).toMatchObject({ pole: null, next: { pole: null } })
    // What was done stays in the history.
    expect(without.care).toMatchObject([{ kind: 'EXTEND_POLE' }])
    await log(pot, ['WET_POLE'], daysAgo(0), 409)
    await send('post', '/postponements', later, 409)
    await send('patch', `/containers/${pot.id}/pole-schedule`, { TIE_IN: 9 }, 404)

    const again = await send<ContainerDetail>('patch', `/containers/${pot.id}`, { pole: { ...unknown, addedOn: daysAgo(1) } }, 200)
    expect(again.pole?.own).toEqual([])
    expect(again.next?.pole?.WET_POLE).toMatchObject({ postponed: null })
  })

  it('has no dates outdoors, and leaves other edits alone', async () => {
    const { pot } = await add(unknown)
    const garden = { name: 'Garden', environment: 'OUTDOOR' }
    const { id: locationId } = await send<{ id: string }>('post', '/locations', garden, 201)
    const moved = await send<ContainerDetail>('patch', `/containers/${pot.id}`, { locationId }, 200)
    expect(moved).toMatchObject({ pole: unknown, next: { pole: null } })
  })

  it('refuses what makes no sense', async () => {
    const { pot, plant } = await add(null)
    await log(pot, ['WET_POLE'], daysAgo(0), 409)
    const to = [{ kind: 'PLANT', plantId: plant.id }]
    await send('post', '/care', { to, kinds: ['WET_POLE'], on: daysAgo(0) }, 400)
    const tomorrow = { pole: { ...unknown, addedOn: daysAgo(-5) } }
    const refused = await send<{ field: string }>('patch', `/containers/${pot.id}`, tomorrow, 400)
    expect(refused.field).toBe('addedOn')

    // And so does the database.
    await database.mossPole.create({ data: { containerId: pot.id } })
    const schedule = (data: object) =>
      database.poleSchedule.create({ data: { poleId: pot.id, kind: 'WET_POLE', days: 3, ...data } })
    await expect(schedule({ kind: 'WATER' })).rejects.toThrow()
    await expect(schedule({ days: 0 })).rejects.toThrow()
    await expect(schedule({})).resolves.toBeTruthy()
    const { id: plantId } = plant
    await expect(database.schedule.create({ data: { plantId, kind: 'TIE_IN', days: 3 } })).rejects.toThrow()
    const entry = { id: 'x', kind: 'WET_POLE', plantId, doneOn: new Date() } as const
    await expect(database.careEntry.create({ data: entry })).rejects.toThrow()
  })
})
