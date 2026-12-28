import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { createApp } from '../app.js'
import type { Database } from './database.js'

const dir = mkdtempSync(join(tmpdir(), 'potluck-client-'))
mkdirSync(join(dir, 'assets'))
writeFileSync(join(dir, 'index.html'), '<title>Potluck</title>')
writeFileSync(join(dir, 'assets', 'app-abc123.js'), 'run()')
afterAll(() => rmSync(dir, { recursive: true }))

const app = createApp({ database: {} as Database, clientDir: dir })

describe('serving the client', () => {
  it.each(['/', '/somewhere/else'])('opens the app at %s, always the latest version', async (path) => {
    const res = await request(app).get(path).set('Accept', 'text/html').expect(200)
    expect(res.text).toContain('Potluck')
    expect(res.headers['cache-control']).toBe('no-cache')
  })

  it('lets phones keep files whose name changes with their contents', async () => {
    const res = await request(app).get('/assets/app-abc123.js').expect(200)
    expect(res.headers['cache-control']).toContain('immutable')
  })

  it('does not answer a missing file with the app', async () => {
    await request(app).get('/assets/old-version.js').expect(404)
  })

  it('still answers unknown API addresses with JSON', async () => {
    const res = await request(app).get('/api/nope').set('Accept', 'text/html').expect(404)
    expect(res.body).toEqual({ error: 'Not found' })
  })
})
