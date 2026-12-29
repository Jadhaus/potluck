import 'dotenv/config'
import { pino } from 'pino'
import { createApp } from './app.js'
import { homeAssistant, sensors, todoList } from './home-assistant/client.js'
import { startList, startRooms } from './home-assistant/clock.js'
import { loadConfig } from './lib/config.js'
import { createDatabase } from './lib/database.js'
import { cloudflareAccess } from './people/access.js'
import { startReminders } from './reminders/clock.js'

const config = loadConfig()
const logger = pino({ level: config.LOG_LEVEL })
const database = createDatabase(config.DATABASE_URL)
const { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: audience, OWNER_EMAIL: ownerEmail } = config
const signIn =
  team && audience && ownerEmail
    ? { emailOf: cloudflareAccess({ team, audience }), ownerEmail }
    : undefined
const { CLAUDE_URL: claudeUrl, CLAUDE_ACCESS_AUD: claudeAudience } = config
const claude =
  team && claudeUrl && claudeAudience
    ? { url: claudeUrl, emailOf: cloudflareAccess({ team, audience: claudeAudience }) }
    : undefined
const { HOME_ASSISTANT_URL: url, HOME_ASSISTANT_TOKEN: token, HOME_ASSISTANT_LIST: list } = config
const home = url && token ? homeAssistant({ url, token }) : undefined
const roomSensors = home && sensors(home)
const app = createApp({
  logger,
  database,
  signIn,
  claude,
  sitterUrl: config.SITTER_URL,
  sensors: roomSensors,
  clientDir: config.CLIENT_DIR,
  photosDir: config.PHOTOS_DIR,
})

// loadConfig refuses any address but this computer's own unless sign-in is on.
const server = app.listen(config.API_PORT, config.API_HOST, (err) => {
  if (err) {
    logger.fatal({ err }, 'could not start')
    process.exit(1)
  }
  logger.info(`Potluck server on http://${config.API_HOST}:${config.API_PORT}, sign-in ${signIn ? 'on' : 'off'}, Claude ${claude ? 'on' : 'off'}, sitter links ${config.SITTER_URL ? 'on' : 'off'}, Home Assistant ${home ? 'on' : 'off'}`)
})

// They go to people, so there are none without sign-in.
const stopReminders = signIn ? startReminders(database, logger) : () => {}

const stopList = home && list ? startList(database, logger, todoList(home, list)) : () => {}
const stopRooms = roomSensors ? startRooms(database, logger, roomSensors) : () => {}

function stop() {
  stopReminders()
  stopList()
  stopRooms()
  server.close(() => {
    void database.$disconnect().finally(() => process.exit(0))
  })
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
