import type { Device } from '@potluck/shared'
import { generateVAPIDKeys, sendNotification, WebPushError } from 'web-push'
import type { PushKeys } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'

export interface Message {
  title: string
  body: string
}

/** "gone" is for good: the person took the app off or blocked it. "failed" is worth another try. */
export type Outcome = { result: 'sent' | 'gone' } | { result: 'failed'; why: string }
export type SendPush = (
  device: Device,
  message: Message,
  keys: PushKeys,
  /** After this long it's dropped, if the device is off or out of reach. */
  seconds: number,
) => Promise<Outcome>

// Push services want a way to reach whoever runs the sender. This says what it is, not whose.
const contact = 'https://github.com/Jadhaus/potluck'

export const sendPush: SendPush = async (device, message, { publicKey, privateKey }, seconds) => {
  try {
    await sendNotification(device, JSON.stringify(message), {
      vapidDetails: { subject: contact, publicKey, privateKey },
      TTL: seconds,
      // Without it a phone that's asleep may hold it back until it's picked up.
      urgency: 'high',
      timeout: 10_000,
    })
    return { result: 'sent' }
  } catch (err) {
    if (!(err instanceof WebPushError)) {
      return { result: 'failed', why: err instanceof Error ? err.message : 'unknown' }
    }
    if (err.statusCode === 404 || err.statusCode === 410) return { result: 'gone' }
    return { result: 'failed', why: `${err.statusCode} ${err.body.slice(0, 200)}` }
  }
}

export async function pushKeys(database: Database): Promise<PushKeys> {
  const found = await database.pushKeys.findUnique({ where: { id: 1 } })
  if (found) return found
  // Two people can get here at once, and must end up with the same pair.
  await database.pushKeys.createMany({ data: [{ id: 1, ...generateVAPIDKeys() }], skipDuplicates: true })
  return database.pushKeys.findUniqueOrThrow({ where: { id: 1 } })
}

/** Sends to some devices, and forgets any that are gone. */
export async function sendToAll(
  database: Database,
  push: SendPush,
  where: { personId: string; endpoint?: string },
  message: Message,
  seconds: number,
) {
  const [keys, devices] = await Promise.all([pushKeys(database), database.device.findMany({ where })])
  const outcomes = await Promise.all(
    devices.map(async ({ endpoint, p256dh, auth }) => {
      const outcome = await push({ endpoint, keys: { p256dh, auth } }, message, keys, seconds)
      if (outcome.result === 'gone') await database.device.deleteMany({ where: { endpoint } })
      return outcome
    }),
  )
  return {
    sent: outcomes.filter(({ result }) => result === 'sent').length,
    problems: outcomes.flatMap((outcome) => (outcome.result === 'failed' ? [outcome.why] : [])),
  }
}
