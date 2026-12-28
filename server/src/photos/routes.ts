import { photoDay } from '@potluck/shared'
import express, { Router, type ErrorRequestHandler } from 'express'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { checkNotFuture } from '../plants/moves.js'
import { fromDay, toPhoto } from '../plants/serialize.js'
import { readPhoto, type PhotoFiles } from './files.js'

const limit = '40mb'

const tooBig: ErrorRequestHandler = (err, _req, _res, next) => {
  next(err?.status === 413 ? new RequestError(413, 'That photo is over 40 MB. Use a smaller one.') : err)
}

export function photoRoutes(database: Database, files: PhotoFiles) {
  const router = Router()

  async function find(id: string) {
    const photo = await database.photo.findUnique({ where: { id } })
    if (!photo) throw new RequestError(404, "That photo doesn't exist.")
    return photo
  }

  // The body is the picture itself. `on` is today where the person is, for one that doesn't say.
  router.post(
    '/plants/:id/photos',
    express.raw({ type: 'application/octet-stream', limit }),
    async (req, res) => {
      const plantId = String(req.params.id)
      const { on: today } = photoDay.parse(req.query)
      checkNotFuture(today)
      if (!(await database.plant.findUnique({ where: { id: plantId } }))) {
        throw new RequestError(404, "That plant doesn't exist.")
      }
      if (!Buffer.isBuffer(req.body)) throw new RequestError(400, 'Choose a photo.')
      const { on, width, height, ...pictures } = await readPhoto(req.body)
      // A camera with its clock wrong could say any day.
      const takenOn = fromDay(on && on >= '1990-01-01' && on <= today ? on : today)
      const id = shortId()
      try {
        // The files come first, so a photo in the list always has them.
        await files.save(id, pictures)
        const photo = await database.photo.create({ data: { id, plantId, takenOn, width, height } })
        res.status(201).json(toPhoto(photo))
      } catch (err) {
        await files.remove(id)
        throw err
      }
    },
  )

  router.patch('/photos/:id', async (req, res) => {
    const { id } = await find(req.params.id)
    const { on } = photoDay.parse(req.body)
    checkNotFuture(on)
    res.json(toPhoto(await database.photo.update({ where: { id }, data: { takenOn: fromDay(on) } })))
  })

  router.delete('/photos/:id', async (req, res) => {
    const { id } = await find(req.params.id)
    await database.photo.delete({ where: { id } })
    await files.remove(id)
    res.json({ id })
  })

  for (const size of ['large', 'small'] as const) {
    router.get(size === 'large' ? '/photos/:id' : '/photos/:id/small', async (req, res) => {
      const { id } = await find(String(req.params.id))
      res.sendFile(files.path(id, size), {
        // Never changes, but it's only for this household.
        headers: { 'Cache-Control': 'private, max-age=31536000, immutable' },
        cacheControl: false,
      }, (err) => {
        if (!err || res.headersSent) return
        req.log.error({ err }, 'photo file missing')
        res.status(404).set('Cache-Control', 'no-store').json({ error: "That photo's file is missing." })
      })
    })
  }

  router.use(tooBig)
  return router
}
