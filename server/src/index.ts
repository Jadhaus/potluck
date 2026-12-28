import 'dotenv/config'
import { pino } from 'pino'
import { createApp } from './app.js'
import { loadConfig } from './lib/config.js'
import { createDatabase } from './lib/database.js'

const config = loadConfig()
const logger = pino({ level: config.LOG_LEVEL })
const database = createDatabase(config.DATABASE_URL)
const app = createApp({ logger, database, clientDir: config.CLIENT_DIR })

// API_HOST defaults to this computer only. There is no sign-in yet (#7), so
// nobody else on the network may read or change anything.
const server = app.listen(config.API_PORT, config.API_HOST, (err) => {
  if (err) {
    logger.fatal({ err }, 'could not start')
    process.exit(1)
  }
  logger.info(`Potluck server on http://${config.API_HOST}:${config.API_PORT}`)
})

function stop() {
  server.close(() => {
    void database.$disconnect().finally(() => process.exit(0))
  })
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
