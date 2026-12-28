import { oneDevice, reminderInput, type Reminder } from '@potluck/shared'
import { Router } from 'express'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { signedIn } from '../people/signIn.js'
import { fromDay } from '../plants/serialize.js'
import { localTime, minuteOf } from './clock.js'
import { pushKeys, sendToAll, type SendPush } from './push.js'

export function reminderRoutes(database: Database, push: SendPush) {
  const router = Router()

  async function read(personId: string): Promise<Reminder> {
    const [{ publicKey }, reminder, devices] = await Promise.all([
      pushKeys(database),
      database.reminder.findUnique({ where: { personId } }),
      database.device.findMany({ where: { personId }, orderBy: { createdAt: 'asc' } }),
    ])
    return { publicKey, at: reminder?.at ?? null, devices: devices.map(({ endpoint }) => endpoint) }
  }

  router.get('/reminder', async (_req, res) => {
    res.json(await read(signedIn(res).id))
  })

  /** Turns it on for one device, and sets the time for all of that person's. */
  router.put('/reminder', async (req, res) => {
    const { id: personId } = signedIn(res)
    const { at, timeZone, device } = reminderInput.parse(req.body)
    const { endpoint, keys } = device
    const { day, minute } = localTime(new Date(), timeZone)
    // A time that's already gone by starts tomorrow, not with one right now.
    const started = minuteOf(at) <= minute ? { sentOn: fromDay(day) } : {}
    await database.$transaction(async (tx) => {
      const before = await tx.reminder.findUnique({ where: { personId } })
      await tx.reminder.upsert({
        where: { personId },
        create: { personId, at, timeZone, ...started },
        update: { at, timeZone, ...(before?.at !== at && started) },
      })
      // Whoever turned it on last on a shared device gets them there.
      await tx.device.upsert({
        where: { endpoint },
        create: { endpoint, ...keys, personId },
        update: { ...keys, personId },
      })
    })
    res.json(await read(personId))
  })

  router.delete('/reminder/device', async (req, res) => {
    const { id: personId } = signedIn(res)
    await database.device.deleteMany({ where: { personId, endpoint: oneDevice.parse(req.body).endpoint } })
    res.json(await read(personId))
  })

  router.post('/reminder/test', async (req, res) => {
    const { id: personId } = signedIn(res)
    const { endpoint } = oneDevice.parse(req.body)
    const message = { title: 'Reminders work', body: 'This is a test from Potluck.' }
    const { sent, problems } = await sendToAll(database, push, { personId, endpoint }, message, 60)
    if (problems.length > 0) {
      req.log.warn({ problems }, 'could not send a test')
      throw new RequestError(503, "The test couldn't be sent. Try again in a minute.")
    }
    if (sent === 0) throw new RequestError(409, 'Reminders had stopped on this device. Turn them on again.')
    res.json(await read(personId))
  })

  return router
}
