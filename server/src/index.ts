import 'dotenv/config'
import { pino } from 'pino'
import { createApp } from './app.js'
import { loadConfig } from './lib/config.js'
import { createDatabase, pingDatabase } from './lib/database.js'

const config = loadConfig()
const logger = pino({ level: config.LOG_LEVEL })
const database = createDatabase(config.DATABASE_URL)
const app = createApp({ logger, pingDatabase: () => pingDatabase(database) })

const server = app.listen(config.API_PORT, (err) => {
  if (err) {
    logger.fatal({ err }, 'could not start')
    process.exit(1)
  }
  logger.info(`Potluck server on http://localhost:${config.API_PORT}`)
})

function stop() {
  server.close(() => {
    void database.$disconnect().finally(() => process.exit(0))
  })
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
