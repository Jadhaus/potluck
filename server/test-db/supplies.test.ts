import type { Supply } from '@potluck/shared'
import request from 'supertest'
import { afterAll, beforeEach, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const api = request(createApp({ database }))
beforeEach(() => database.$executeRaw`TRUNCATE "Supply"`)
afterAll(() => database.$disconnect())

const bark = { name: 'Orchid bark', kind: 'SOIL', level: 'ENOUGH', notes: null }
const add = async (body: object = {}, status = 201): Promise<Supply> =>
  (await api.post('/api/supplies').send({ ...bark, ...body }).expect(status)).body
const all = async (): Promise<Supply[]> => (await api.get('/api/supplies').expect(200)).body

it('keeps each thing once, however it is written', async () => {
  const saved = await add()
  expect(saved).toMatchObject(bark)
  expect(await add({ name: 'orchid BARK' }, 409)).toMatchObject({ field: 'name' })
  const perlite = await add({ name: 'Perlite' })
  await api.patch(`/api/supplies/${perlite.id}`).send({ name: 'Orchid Bark' }).expect(409)
  // Its own name in other letters is no clash.
  await api.patch(`/api/supplies/${saved.id}`).send({ name: 'Orchid Bark' }).expect(200)
  expect((await all()).map(({ name }) => name)).toEqual(['Orchid Bark', 'Perlite'])
})

it('changes only what was sent, and removes', async () => {
  const { id } = await add({ notes: 'Medium chips' })
  const { body } = await api.patch(`/api/supplies/${id}`).send({ level: 'OUT' }).expect(200)
  expect(body).toEqual({ ...bark, id, level: 'OUT', notes: 'Medium chips' })
  await api.delete(`/api/supplies/${id}`).expect(200)
  expect(await all()).toEqual([])
  await api.delete(`/api/supplies/${id}`).expect(404)
  await api.patch(`/api/supplies/${id}`).send({ level: 'LOW' }).expect(404)
})
