import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase, pingDatabase } from '../src/lib/database.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
afterAll(() => database.$disconnect())

describe('with a real database', () => {
  it('reports it as connected', async () => {
    const app = createApp({ pingDatabase: () => pingDatabase(database) })
    const res = await request(app).get('/api/health').expect(200)
    expect(res.body).toEqual({ status: 'ok', database: 'connected' })
  })

  it('has the migrations applied', async () => {
    const rows = await database.$queryRaw<{ unfinished: number; total: number }[]>`
      SELECT count(*)::int AS total,
             (count(*) FILTER (WHERE finished_at IS NULL))::int AS unfinished
      FROM _prisma_migrations`
    expect(rows[0]?.total).toBeGreaterThan(0)
    expect(rows[0]?.unfinished).toBe(0)
  })

  it('reports an unreachable database as unavailable', async () => {
    const missing = createDatabase('postgresql://nobody:nobody@localhost:1/none_test')
    const app = createApp({ pingDatabase: () => pingDatabase(missing) })
    await request(app).get('/api/health').expect(503)
    await missing.$disconnect()
  })
})
