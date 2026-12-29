import { roomSensorsInput } from '@potluck/shared'
import { Router } from 'express'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import type { Sensors } from './client.js'
import { linkRoom, roomSensors } from './rooms.js'

export function homeAssistantRoutes(database: Database, sensors?: Sensors) {
  const router = Router()

  router.get('/room-sensors', async (_req, res) => {
    res.json(sensors ? await roomSensors(database, sensors) : null)
  })

  router.put('/locations/:id/sensors', async (req, res) => {
    if (!sensors) throw new RequestError(409, "This Potluck isn't connected to Home Assistant.")
    await linkRoom(database, sensors, req.params.id, roomSensorsInput.parse(req.body))
    res.json(await roomSensors(database, sensors))
  })

  return router
}
