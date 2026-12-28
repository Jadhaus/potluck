import { readFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { Router } from 'express'
import { ZipFile } from 'yazl'
import { today } from '../claude/answers.js'
import type { Database } from '../lib/database.js'
import type { PhotoFiles } from '../photos/files.js'
import { namePhotos, readMe, toJson, toSpreadsheets } from './files.js'
import { readEverything } from './read.js'

export function exportRoutes(database: Database, files: PhotoFiles) {
  const router = Router()

  // Sent as it's made, so a home with many photos needs no more memory than one with few.
  router.get('/export', async (req, res) => {
    const everything = await readEverything(database)
    const nameOf = namePhotos(everything)
    const found = await Promise.all(everything.Photo.map(({ id }) => files.has(id)))
    const missing = everything.Photo.filter((_, i) => !found[i]).map(nameOf)
    if (missing.length > 0) req.log.error({ count: missing.length }, 'photo files missing from an export')

    const zip = new ZipFile()
    // A photo deleted since then ends the download, so part of a file can't pass for a whole one.
    zip.on('error', (err: Error) => (zip.outputStream as Readable).destroy(err))
    const texts = {
      'Read me.txt': readMe(missing),
      ...toSpreadsheets(everything),
      'potluck.json': toJson(everything, new Date()),
    }
    for (const [name, text] of Object.entries(texts)) zip.addBuffer(Buffer.from(text), name)
    for (const photo of everything.Photo.filter((_, i) => found[i])) {
      // Read whole, one at a time: a photo is small, and this leaves no file open if the download stops.
      zip.addReadStreamLazy(nameOf(photo), { compress: false }, (done) => {
        readFile(files.path(photo.id, 'large')).then(
          (data) => done(null, Readable.from([data])),
          (err) => done(err, Readable.from([])),
        )
      })
    }
    zip.end()

    res.attachment(`potluck-${today()}.zip`)
    res.set('Cache-Control', 'private, no-store')
    await pipeline(zip.outputStream, res).catch((err: unknown) => {
      req.log.warn({ err }, 'export stopped early')
    })
  })

  return router
}
