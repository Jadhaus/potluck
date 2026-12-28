import { sitterInput, tripInput } from '@potluck/shared'
import { Router } from 'express'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { readTrip, removeSitter, removeTrip, setSitter, setTrip } from './trips.js'

export function tripRoutes(database: Database, sitterUrl?: string) {
  const router = Router()

  router.get('/trip', async (_req, res) => {
    res.json(await readTrip(database, sitterUrl))
  })

  router.put('/trip', async (req, res) => {
    await setTrip(database, tripInput.parse(req.body))
    res.json(await readTrip(database, sitterUrl))
  })

  router.delete('/trips/:id', async (req, res) => {
    await removeTrip(database, req.params.id)
    res.json({ id: req.params.id })
  })

  router.put('/trips/:id/sitter', async (req, res) => {
    if (!sitterUrl) throw new RequestError(409, 'This Potluck has no address for sitters yet.')
    await setSitter(database, req.params.id, sitterInput.parse(req.body))
    res.json(await readTrip(database, sitterUrl))
  })

  router.delete('/trips/:id/sitter', async (req, res) => {
    await removeSitter(database, req.params.id)
    res.json(await readTrip(database, sitterUrl))
  })

  return router
}
