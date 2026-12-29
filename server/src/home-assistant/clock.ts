import type { Logger } from 'pino'
import type { Database } from '../lib/database.js'
import { localTime } from '../reminders/clock.js'
import type { Sensors, TodoList } from './client.js'
import { syncList } from './list.js'
import { readRooms } from './rooms.js'

const syncEveryMs = 30_000
const readEveryMs = 60 * 60 * 1000

/** Does something now and every so often from now on. Gives back how to stop. */
function repeat(work: () => Promise<void>, everyMs: number, logger: Logger, what: string): () => void {
  let busy = false
  let working: boolean | undefined
  async function run() {
    if (busy) return
    busy = true
    try {
      await work()
      if (!working) logger.info(`Home Assistant: ${what} up to date`)
      working = true
    } catch (err) {
      // Said once, not every time, until it works again.
      if (working !== false) logger.error({ err }, `Home Assistant: could not update the ${what}`)
      working = false
    } finally {
      busy = false
    }
  }
  void run()
  const timer = setInterval(() => void run(), everyMs)
  return () => clearInterval(timer)
}

export const startList = (database: Database, logger: Logger, list: TodoList) =>
  repeat(
    () => {
      // The home's own day, from TZ.
      const { day } = localTime(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone)
      return syncList(database, list, day)
    },
    syncEveryMs,
    logger,
    'to-do list',
  )

export const startRooms = (database: Database, logger: Logger, sensors: Sensors) =>
  repeat(() => readRooms(database, sensors), readEveryMs, logger, 'room readings')
