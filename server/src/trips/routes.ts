import { tripInput } from '@potluck/shared'
import { Router } from 'express'
import type { Database } from '../lib/database.js'
import { readTrip, removeTrip, setTrip } from './trips.js'

export function tripRoutes(database: Database) {
  const router = Router()

  router.get('/trip', async (_req, res) => {
    res.json(await readTrip(database))
  })

  router.put('/trip', async (req, res) => {
    await setTrip(database, tripInput.parse(req.body))
    res.json(await readTrip(database))
  })

  router.delete('/trips/:id', async (req, res) => {
    await removeTrip(database, req.params.id)
    res.json({ id: req.params.id })
  })

  return router
}
