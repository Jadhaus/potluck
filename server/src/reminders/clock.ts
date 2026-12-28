import type { Logger } from 'pino'
import type { Database } from '../lib/database.js'
import { fromDay, toDay } from '../plants/serialize.js'
import { sendPush, sendToAll, type SendPush } from './push.js'
import { needsCare, summaryWords } from './summary.js'

const checkEveryMs = 60_000
/**
 * How long after the chosen time a reminder may still arrive, if the server or the phone was off.
 * After that it waits for the next day, so nobody is woken by a late one.
 */
const latestMinutes = 120

/** The day and the minute of that day, somewhere. */
export function localTime(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return {
    day: `${get('year')}-${get('month')}-${get('day')}`,
    minute: Number(get('hour')) * 60 + Number(get('minute')),
  }
}

/** Minutes since midnight, from HH:MM. */
export const minuteOf = (at: string) => Number(at.slice(0, 2)) * 60 + Number(at.slice(3))

/** Sends everyone whose time it is their summary. */
export async function remind(database: Database, logger: Logger, push: SendPush = sendPush, now = new Date()) {
  const reminders = await database.reminder.findMany({
    where: { person: { removedAt: null, devices: { some: {} } } },
  })
  for (const { personId, at, timeZone, sentOn } of reminders) {
    const { day, minute } = localTime(now, timeZone)
    const late = minute - minuteOf(at)
    if (late < 0 || late >= latestMinutes || (sentOn && toDay(sentOn) >= day)) continue
    try {
      // Marked first, so nothing that goes wrong can send it twice.
      const { count } = await database.reminder.updateMany({
        where: { personId, sentOn },
        data: { sentOn: fromDay(day) },
      })
      if (count === 0) continue
      const message = summaryWords(await needsCare(database, personId, day))
      if (!message) continue
      const { sent, problems } = await sendToAll(database, push, { personId }, message, (latestMinutes - late) * 60)
      if (problems.length > 0) logger.warn({ problems }, 'could not send a reminder')
      if (sent === 0 && problems.length > 0) {
        // Nobody got it, so try again in a minute.
        await database.reminder.updateMany({ where: { personId, sentOn: fromDay(day) }, data: { sentOn } })
      }
    } catch (err) {
      logger.error({ err }, 'could not make a reminder')
    }
  }
}

/** Checks every minute from now on. Gives back how to stop. */
export function startReminders(database: Database, logger: Logger): () => void {
  let busy = false
  const timer = setInterval(() => {
    if (busy) return
    busy = true
    remind(database, logger)
      .catch((err: unknown) => logger.error({ err }, 'could not check the reminders'))
      .finally(() => {
        busy = false
      })
  }, checkEveryMs)
  return () => clearInterval(timer)
}
