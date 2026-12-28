import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { fromBufferPromise } from 'yauzl'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const photosDir = mkdtempSync(join(tmpdir(), 'potluck-export-'))
const email = 'kim@example.com'
const api = request(
  createApp({ database, photosDir, signIn: { ownerEmail: email, emailOf: async () => email } }),
)

beforeEach(
  () =>
    database.$executeRaw`TRUNCATE "Location", "Container", "Plant", "Home", "Person", "PushKeys" CASCADE`,
)
afterAll(async () => {
  rmSync(photosDir, { recursive: true })
  await database.$disconnect()
})

async function download() {
  const res = await api.get('/api/export').buffer().parse((stream, done) => {
    const parts: Buffer[] = []
    stream.on('data', (part: Buffer) => parts.push(part))
    stream.on('end', () => done(null, Buffer.concat(parts)))
  }).expect(200)
  const files = new Map<string, Buffer>()
  const zip = await fromBufferPromise(res.body)
  for await (const entry of zip.eachEntry()) {
    const parts: Buffer[] = []
    for await (const part of await zip.openReadStreamPromise(entry)) parts.push(part as Buffer)
    files.set(entry.fileName, Buffer.concat(parts))
  }
  const text = (name: string) => files.get(name)!.toString()
  return { res, files, text, rows: (name: string) => text(name).trimEnd().split('\r\n').slice(1) }
}

const post = async (path: string, body: object): Promise<{ id: string }> =>
  (await api.post(`/api${path}`).send(body).expect(201)).body

describe('the export', () => {
  it('has every plant, pot, move, job and photo', async () => {
    const room = await post('/locations', { name: 'Kitchen', environment: 'INDOOR' })
    const blue = await post('/containers', { type: 'POT', name: 'Blue, chipped', material: 'TERRACOTTA', locationId: room.id })
    const plain = await post('/containers', { type: 'POT' })
    const ivy = await post('/plants', {
      nickname: 'Ivy/1',
      species: 'Hedera helix',
      to: { kind: 'CONTAINER', containerId: blue.id },
      on: '2026-01-01',
    })
    const basil = await post('/plants', { nickname: 'Basil', to: { kind: 'CONTAINER', containerId: blue.id }, on: '2026-02-01' })
    const log = (on: string, notes?: string) =>
      api.post('/api/care').send({ to: [{ kind: 'CONTAINER', containerId: blue.id }], kinds: ['WATER'], on, notes }).expect(201)
    await log('2025-12-30')
    await log('2026-01-15', '=1+1')
    await log('2026-02-10')
    await post(`/plants/${ivy.id}/moves`, { to: { kind: 'CONTAINER', containerId: plain.id }, on: '2026-03-01' })
    await api
      .patch(`/api/plants/${basil.id}/propagation`)
      .send({ parentIds: [ivy.id], method: 'STEM_CUTTING', medium: 'LECA', startedOn: '2026-01-10', pottedOn: '2026-02-01' })
      .expect(200)
    await api.put(`/api/plants/${basil.id}/ending`).send({ how: 'GIVEN_AWAY', on: '2026-03-05', notes: 'To a friend' }).expect(200)
    const picture = await sharp({ create: { width: 40, height: 20, channels: 3, background: '#3f8f4c' } }).jpeg().toBuffer()
    const { body: photo } = await api
      .post(`/api/plants/${ivy.id}/photos?on=2026-03-02`)
      .set('Content-Type', 'application/octet-stream')
      .send(picture)
      .expect(201)

    const { res, files, text, rows } = await download()
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename=potluck-\d{4}-\d\d-\d\d\.zip$/)
    expect(res.headers['cache-control']).toBe('private, no-store')

    expect(rows('plants.csv')).toEqual([
      `Ivy/1,Hedera helix,,Shared,,Pot,Pot with Ivy/1,2026-03-01,,,,,,,,,,${ivy.id}`,
      `Basil,,,Shared,,,,,Ivy/1,Given away,2026-03-05,,To a friend,,,,,${basil.id}`,
    ])
    expect(rows('cuttings.csv')).toEqual([
      `Basil,Ivy/1,Stem cutting,LECA,2026-01-10,,,2026-02-01,Given away,2026-03-05,${basil.id}`,
    ])
    expect(rows('pots.csv')[0]).toMatch(/^"Blue, chipped",,Kitchen,Pot,Terracotta,/)
    // Each job names the plants that were in the pot that day.
    expect(rows('care.csv').map((row) => row.split(',"Blue')[0])).toEqual([
      '2025-12-30,Water,Ivy/1',
      '2026-01-15,Water,Ivy/1',
      '2026-02-10,Water,"Ivy/1, Basil"',
    ])
    expect(rows('care.csv')[1]).toContain(",'=1+1,kim,No,")
    expect(rows('moves.csv')).toHaveLength(3)

    const stored = files.get(`photos/Ivy 1 2026-03-02 (${photo.id}).webp`)
    expect(stored?.equals(readFileSync(join(photosDir, `${photo.id}.webp`)))).toBe(true)

    const all = JSON.parse(text('potluck.json'))
    expect(all.CareEntry[1]).toMatchObject({ doneOn: '2026-01-15', notes: '=1+1', containerId: blue.id })
    expect(all.Placement[0]).toMatchObject({ plantId: ivy.id, startedOn: '2026-01-01', endedOn: '2026-03-01' })
    expect(all.Photo).toMatchObject([{ id: photo.id, takenOn: '2026-03-02' }])
  })

  it('leaves out emails, reminders and keys', async () => {
    const me = await database.person.create({ data: { id: 'kim', name: 'Kim', email } })
    await database.device.create({ data: { endpoint: 'https://push.example.com/1', p256dh: 'p-secret', auth: 'a-secret', personId: me.id } })
    await database.reminder.create({ data: { personId: me.id, at: '08:15', timeZone: 'UTC' } })
    await database.pushKeys.create({ data: { publicKey: 'public', privateKey: 'k-secret' } })
    const { files } = await download()
    const everything = [...files.values()].join('\n')
    for (const secret of [email, 'secret', 'push.example.com', '08:15']) expect(everything).not.toContain(secret)
    expect(everything).toContain('Kim')
  })

  it('says which photos are missing, and still gives the rest', async () => {
    const fern = await post('/plants', { nickname: 'Fern', to: { kind: 'WATER', locationId: null }, on: '2026-01-01' })
    await database.photo.create({ data: { id: 'gone', plantId: fern.id, takenOn: new Date('2026-01-02'), width: 4, height: 3 } })
    const { files, text } = await download()
    expect(text('Read me.txt')).toContain('photos/Fern 2026-01-02 (gone).webp')
    expect([...files.keys()].filter((name) => name.startsWith('photos/'))).toEqual([])
  })

  it('works on an empty Potluck', async () => {
    const { text } = await download()
    expect(JSON.parse(text('potluck.json'))).toMatchObject({ Plant: [], Container: [], CareEntry: [] })
    expect(text('Read me.txt')).not.toContain('missing')
  })
})
