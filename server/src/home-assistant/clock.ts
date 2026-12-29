import type { Logger } from 'pino'
import type { Database } from '../lib/database.js'
import { localTime } from '../reminders/clock.js'
import type { TodoList } from './client.js'
import { syncList } from './list.js'

const syncEveryMs = 30_000

/** Keeps the list up to date from now on. Gives back how to stop. */
export function startList(database: Database, logger: Logger, list: TodoList): () => void {
  let busy = false
  let working: boolean | undefined
  async function sync() {
    if (busy) return
    busy = true
    try {
      // The home's own day, from TZ.
      const { day } = localTime(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone)
      await syncList(database, list, day)
      if (!working) logger.info('the Home Assistant list is up to date')
      working = true
    } catch (err) {
      // Said once, not every time, until it works again.
      if (working !== false) logger.error({ err }, 'could not update the Home Assistant list')
      working = false
    } finally {
      busy = false
    }
  }
  void sync()
  const timer = setInterval(() => void sync(), syncEveryMs)
  return () => clearInterval(timer)
}
