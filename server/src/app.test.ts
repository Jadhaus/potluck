import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import type { Database } from './lib/database.js'

const withQuery = ($queryRaw: () => Promise<unknown>) =>
  createApp({ database: { $queryRaw } as unknown as Database })
const working = withQuery(async () => [])
const broken = withQuery(async () => {
  throw new Error('secret connection details')
})

describe('GET /api/health', () => {
  it('reports a working database', async () => {
    const res = await request(working).get('/api/health').expect(200)
    expect(res.body).toEqual({ status: 'ok', database: 'connected' })
  })

  it('returns 503 without details when the database is down', async () => {
    const res = await request(broken).get('/api/health').expect(503)
    expect(res.body).toEqual({ status: 'error', database: 'unavailable' })
  })
})

describe('errors', () => {
  it('answers unknown API addresses with JSON', async () => {
    const res = await request(working).get('/api/nope').expect(404)
    expect(res.body).toEqual({ error: 'Not found' })
  })

  it('answers broken JSON with 400', async () => {
    const res = await request(working)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{')
      .expect(400)
    expect(res.body).toEqual({ error: 'Invalid request' })
  })
})
