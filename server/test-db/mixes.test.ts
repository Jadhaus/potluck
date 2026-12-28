import type { ContainerDetail, PlantDetail, Recipe, SoilSuggestion } from '@potluck/shared'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const api = request(createApp({ database }))

beforeEach(async () => {
  await database.$executeRaw`TRUNCATE "Location", "Container", "Plant", "Home", "SoilRecipe" CASCADE`
  await api.put('/api/season').send({ kind: 'GROWING' }).expect(200)
})
afterAll(() => database.$disconnect())

const airy = {
  name: 'Airy mix',
  mix: 'CHUNKY',
  parts: [
    { name: 'Potting mix', parts: 3 },
    { name: 'Orchid bark', parts: 1 },
  ],
  notes: null,
}
const add = async (body: object = {}): Promise<Recipe> =>
  (await api.post('/api/soil-recipes').send({ ...airy, ...body }).expect(201)).body
const recipes = async (): Promise<Recipe[]> => (await api.get('/api/soil-recipes').expect(200)).body
const addPot = async (body: object = {}): Promise<ContainerDetail> =>
  (await api.post('/api/containers').send({ type: 'POT', ...body }).expect(201)).body
const potNow = async (id: string): Promise<ContainerDetail> => (await api.get(`/api/containers/${id}`).expect(200)).body
const addPlant = async (guide: string | null, pot: ContainerDetail): Promise<PlantDetail> =>
  (
    await api
      .post('/api/plants')
      .send({ nickname: guide ?? 'Mystery', guide, to: { kind: 'CONTAINER', containerId: pot.id }, on: '2026-01-01' })
      .expect(201)
  ).body
const suggested = async (pot: ContainerDetail): Promise<SoilSuggestion | null> =>
  (await api.get(`/api/containers/${pot.id}/soil-suggestion`).expect(200)).body
const freshSoil = (pot: ContainerDetail, body: object) =>
  api.post(`/api/containers/${pot.id}/fresh-soil`).send({ on: '2026-02-01', soilMix: null, recipeId: null, ...body })

describe('recipes', () => {
  it('keeps the order things go in, and changes the whole recipe at once', async () => {
    const recipe = await add()
    expect(recipe).toMatchObject(airy)
    const parts = [{ name: 'Perlite', parts: 2 }, ...airy.parts]
    const { body } = await api.put(`/api/soil-recipes/${recipe.id}`).send({ ...airy, parts, notes: 'Wet it first' }).expect(200)
    expect(body).toMatchObject({ parts, notes: 'Wet it first' })
    expect(await recipes()).toEqual([body])
  })

  it("refuses a name that's taken, an ingredient twice and an empty recipe", async () => {
    await add()
    const { body } = await api.post('/api/soil-recipes').send(airy).expect(409)
    expect(body.field).toBe('name')
    const twice = [{ name: 'Perlite', parts: 1 }, { name: 'perlite ', parts: 2 }]
    for (const parts of [twice, [], [{ name: 'Perlite', parts: 0 }]]) {
      await api.post('/api/soil-recipes').send({ ...airy, name: 'Other', parts }).expect(400)
    }
    expect(await recipes()).toHaveLength(1)
  })

  it('takes its pots along when it dries like something else', async () => {
    const recipe = await add()
    const pot = await addPot({ recipeId: recipe.id })
    const other = await addPot({ soilMix: 'CHUNKY' })
    expect(pot).toMatchObject({ soilMix: 'CHUNKY', recipe: { id: recipe.id, name: 'Airy mix' } })
    await api.put(`/api/soil-recipes/${recipe.id}`).send({ ...airy, mix: 'GRITTY' }).expect(200)
    expect(await potNow(pot.id)).toMatchObject({ soilMix: 'GRITTY' })
    expect(await potNow(other.id)).toMatchObject({ soilMix: 'CHUNKY' })
  })

  it('leaves how fast its pots dry when it goes', async () => {
    const recipe = await add()
    const pot = await addPot({ recipeId: recipe.id })
    await api.delete(`/api/soil-recipes/${recipe.id}`).expect(200)
    expect(await potNow(pot.id)).toMatchObject({ soilMix: 'CHUNKY', recipe: null })
    await api.delete(`/api/soil-recipes/${recipe.id}`).expect(404)
    await api.patch(`/api/containers/${pot.id}`).send({ recipeId: recipe.id }).expect(404)
  })

  it('is forgotten when the pot gets another mix, and only then', async () => {
    const pot = await addPot({ recipeId: (await add()).id })
    await api.patch(`/api/containers/${pot.id}`).send({ name: 'Blue' }).expect(200)
    expect((await potNow(pot.id)).recipe).not.toBeNull()
    await api.patch(`/api/containers/${pot.id}`).send({ soilMix: 'MOSS' }).expect(200)
    expect(await potNow(pot.id)).toMatchObject({ soilMix: 'MOSS', recipe: null })
  })
})

describe('new soil', () => {
  it('logs the job, saves the mix and width, and moves the watering date', async () => {
    const pot = await addPot({ soilMix: 'STANDARD' })
    await addPlant('golden-pothos', pot)
    await api
      .post('/api/care')
      .send({ to: [{ kind: 'CONTAINER', containerId: pot.id }], kinds: ['WATER'], on: '2026-02-01' })
      .expect(201)
    const before = (await potNow(pot.id)).next?.water
    const { body } = await freshSoil(pot, { recipeId: (await add({ mix: 'GRITTY' })).id, diameterMm: 200 }).expect(201)
    expect(body).toMatchObject({ soilMix: 'GRITTY', recipe: { name: 'Airy mix' }, diameterMm: 200 })
    expect(body.care[0]).toMatchObject({ kind: 'FRESH_SOIL', on: '2026-02-01' })
    expect(body.next.water.on < before!.on!).toBe(true)
  })

  it('saves nothing when the recipe or the pot is gone', async () => {
    const pot = await addPot({ soilMix: 'STANDARD' })
    await freshSoil(pot, { recipeId: 'gone' }).expect(404)
    expect(await potNow(pot.id)).toMatchObject({ soilMix: 'STANDARD', care: [] })
    await freshSoil({ ...pot, id: 'gone' }, { soilMix: 'MOSS' }).expect((res) => expect(res.status).toBeGreaterThanOrEqual(400))
    expect(await database.careEntry.count()).toBe(0)
  })
})

describe('the suggestion', () => {
  it('goes by the plant, the pot and how it has been watered', async () => {
    const pot = await addPot()
    expect(await suggested(pot)).toBeNull()
    const plant = await addPlant('golden-pothos', pot)
    expect(await suggested(pot)).toMatchObject({ mix: 'STANDARD', plantId: plant.id, why: [] })
    for (const day of ['02', '04', '06', '08', '10', '12']) {
      await api
        .post('/api/care')
        .send({ to: [{ kind: 'CONTAINER', containerId: pot.id }], kinds: ['WATER'], on: `2026-02-${day}` })
        .expect(201)
    }
    expect(await suggested(pot)).toMatchObject({ mix: 'CHUNKY', why: ['WATERED_OFTEN'] })
  })

  it("leaves out a cutting that's still rooting, and a plant with no guide", async () => {
    const pot = await addPot()
    await addPlant(null, pot)
    await api
      .post('/api/cuttings')
      .send({
        parentIds: [],
        species: 'Epipremnum aureum',
        method: 'STEM_CUTTING',
        medium: 'SOIL',
        on: '2026-02-01',
        count: 1,
        to: { kind: 'CONTAINER', containerId: pot.id },
      })
      .expect(201)
    expect(await suggested(pot)).toBeNull()
  })
})
