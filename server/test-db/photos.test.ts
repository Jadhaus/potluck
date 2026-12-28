import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Photo, Plant, PlantDetail } from '@potluck/shared'
import sharp from 'sharp'
import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { createDatabase } from '../src/lib/database.js'
import { testDatabaseUrl } from './url.js'

const database = createDatabase(testDatabaseUrl())
const photosDir = mkdtempSync(join(tmpdir(), 'potluck-photos-'))
const api = request(createApp({ database, photosDir }))

let plantId: string
beforeEach(async () => {
  await database.$executeRaw`TRUNCATE "Location", "Container", "Plant", "Home" CASCADE`
  const res = await api
    .post('/api/plants')
    .send({ nickname: 'Ivy', to: { kind: 'WATER', locationId: null }, on: '2026-01-01' })
  plantId = res.body.id
})
afterAll(async () => {
  rmSync(photosDir, { recursive: true })
  await database.$disconnect()
})

const plain = () => sharp({ create: { width: 40, height: 20, channels: 3, background: '#3f8f4c' } }).jpeg()
/** As a phone would write it: lying on its side, with the day and the place. */
const fromPhone = (taken = '2026:03:05 23:30:00') =>
  plain()
    .withExif({
      IFD0: { Make: 'SecretPhone' },
      IFD2: { DateTimeOriginal: taken },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '1/1 2/1 3/1' },
    })
    .withMetadata({ orientation: 6 })
    .toBuffer()

const add = (picture: Buffer, on = '2026-06-01', id = plantId) =>
  api
    .post(`/api/plants/${id}/photos?on=${on}`)
    .set('Content-Type', 'application/octet-stream')
    .send(picture)
const detail = async (): Promise<PlantDetail> => (await api.get(`/api/plants/${plantId}`)).body

describe('photos', () => {
  it('uses the day it was taken, and turns it the right way up', async () => {
    const { body } = await add(await fromPhone()).expect(201)
    expect(body).toMatchObject({ on: '2026-03-05', width: 20, height: 40 })
  })

  it('keeps nothing about where it was taken, or with what', async () => {
    const original = await fromPhone()
    const before = await sharp(original).metadata()
    expect(before.exif?.includes('SecretPhone')).toBe(true)

    const { body } = await add(original).expect(201)
    for (const path of [`/api/photos/${body.id}`, `/api/photos/${body.id}/small`]) {
      const res = await api.get(path).buffer().expect(200).expect('Content-Type', 'image/webp')
      expect(res.headers['cache-control']).toBe('private, max-age=31536000, immutable')
    }
    const files = readdirSync(photosDir).filter((name) => name.startsWith(body.id))
    expect(files).toHaveLength(2)
    for (const name of files) {
      const stored = readFileSync(join(photosDir, name))
      const { exif, xmp, iptc } = await sharp(stored).metadata()
      expect({ exif, xmp, iptc }).toEqual({ exif: undefined, xmp: undefined, iptc: undefined })
      expect(stored.includes('SecretPhone')).toBe(false)
    }
  })

  it.each([
    ['none', () => plain().toBuffer()],
    ['one in the future', () => fromPhone('2031:01:01 10:00:00')],
  ])("falls back to today when the photo's day is %s", async (_, picture) => {
    const { body } = await add(await picture()).expect(201)
    expect(body.on).toBe('2026-06-01')
  })

  it('lists them newest first, and gives the plant its latest', async () => {
    const { body: march } = await add(await fromPhone())
    const { body: june } = await add(await plain().toBuffer())
    expect((await detail()).photos.map(({ id }) => id)).toEqual([june.id, march.id])

    await api.patch(`/api/photos/${march.id}`).send({ on: '2026-07-01' }).expect(200)
    const [ivy]: Plant[] = (await api.get('/api/plants')).body
    expect(ivy?.photo).toMatchObject({ id: march.id, on: '2026-07-01' } satisfies Partial<Photo>)
  })

  it('refuses what it cannot read, and leaves nothing behind', async () => {
    const before = readdirSync(photosDir)
    expect((await add(Buffer.from('not a photo')).expect(400)).body.error).toContain('JPEG')
    await add(await plain().toBuffer(), '2026-06-01', 'nope').expect(404)
    await add(await plain().toBuffer(), '2999-01-01').expect(400)
    expect((await add(Buffer.alloc(41 * 1024 * 1024)).expect(413)).body.error).toContain('40 MB')
    expect(readdirSync(photosDir)).toEqual(before)
  })

  it('deletes the files with the photo, and with the plant', async () => {
    const { body: one } = await add(await plain().toBuffer())
    const { body: two } = await add(await plain().toBuffer())
    const kept = (id: string) => existsSync(join(photosDir, `${id}.webp`)) || existsSync(join(photosDir, `${id}-small.webp`))

    await api.delete(`/api/photos/${one.id}`).expect(200)
    expect([kept(one.id), kept(two.id)]).toEqual([false, true])
    await api.get(`/api/photos/${one.id}`).expect(404)

    await api.delete(`/api/plants/${plantId}`).expect(200)
    expect(kept(two.id)).toBe(false)
  })

  it('remembers how often to suggest a new one', async () => {
    await api.patch(`/api/plants/${plantId}`).send({ photoMonths: 3 }).expect(200)
    expect(await detail()).toMatchObject({ photoMonths: 3, photo: null })
  })
})
