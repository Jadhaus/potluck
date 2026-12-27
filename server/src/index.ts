import 'dotenv/config'
import { pino } from 'pino'
import { createApp } from './app.js'
import { loadConfig } from './lib/config.js'
import { createDatabase } from './lib/database.js'

const config = loadConfig()
const logger = pino({ level: config.LOG_LEVEL })
const database = createDatabase(config.DATABASE_URL)
const app = createApp({ logger, database })

// This computer only. There is no sign-in yet (#7), so nobody else on the
// network may read or change anything.
const server = app.listen(config.API_PORT, '127.0.0.1', (err) => {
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
