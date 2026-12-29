import type { Health } from '@potluck/shared'
import express, { type ErrorRequestHandler } from 'express'
import { pino, type Logger } from 'pino'
import { pinoHttp } from 'pino-http'
import { ZodError } from 'zod'
import { claudeRoutes, type ClaudeSignIn } from './claude/routes.js'
import { exportRoutes } from './export/routes.js'
import { type Database, pingDatabase } from './lib/database.js'
import { AlreadyDone, RequestError } from './lib/errors.js'
import type { Sensors } from './home-assistant/client.js'
import { homeAssistantRoutes } from './home-assistant/routes.js'
import { serveClient } from './lib/client.js'
import { peopleRoutes } from './people/routes.js'
import { requirePerson, type SignIn } from './people/signIn.js'
import { photoFiles } from './photos/files.js'
import { photoRoutes } from './photos/routes.js'
import { sendPush, type SendPush } from './reminders/push.js'
import { reminderRoutes } from './reminders/routes.js'
import { plantRoutes } from './plants/routes.js'
import { tripRoutes } from './trips/routes.js'
import { sitterSite } from './trips/sitter.js'

interface AppOptions {
  database: Database
  logger?: Logger
  /** Without it anyone who can reach the server is let in, so it must only listen to this computer. */
  signIn?: SignIn
  /** How Claude gets in, as one person at a time. Without it, Claude can't. */
  claude?: ClaudeSignIn
  /** Where sitters open their link. Everything there skips sign-in. Without it, there are no links. */
  sitterUrl?: string
  /** What measures the rooms. Without it, Potluck doesn't offer to link any. */
  sensors?: Sensors
  /** The built client. Without it, only the API is served. */
  clientDir?: string
  /** Where photos are kept. */
  photosDir?: string
  /** How notifications go out. Tests replace it. */
  push?: SendPush
}

export function createApp({
  database,
  logger = pino({ level: 'silent' }),
  signIn,
  claude,
  sitterUrl,
  sensors,
  clientDir,
  photosDir = 'uploads',
  push = sendPush,
}: AppOptions) {
  const files = photoFiles(photosDir)
  const app = express()
  app.disable('x-powered-by')
  app.use(
    pinoHttp({
      logger,
      redact: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers["cf-access-jwt-assertion"]',
        'req.headers["cf-access-authenticated-user-email"]',
      ],
    }),
  )
  app.use(express.json())

  // Its own address gets the sitter's page and nothing else, before anything that needs a sign-in.
  if (sitterUrl) {
    const { host } = new URL(sitterUrl)
    const site = sitterSite(database, files, clientDir)
    app.use((req, res, next) => (req.headers.host === host ? site(req, res, next) : next()))
  }

  app.get('/api/health', async (req, res) => {
    try {
      await pingDatabase(database)
      res.json({ status: 'ok', database: 'connected' } satisfies Health)
    } catch (err) {
      req.log.error({ err }, 'database check failed')
      res.status(503).json({ status: 'error', database: 'unavailable' } satisfies Health)
    }
  })

  // Everything below is for the household only.
  if (signIn) app.use('/api', requirePerson(database, signIn))
  app.use('/api', peopleRoutes(database, signIn, claude?.url))
  app.use('/api', reminderRoutes(database, push))
  app.use('/api', photoRoutes(database, files))
  app.use('/api', exportRoutes(database, files))
  app.use('/api', homeAssistantRoutes(database, sensors))
  app.use('/api', tripRoutes(database, sitterUrl))
  app.use('/api', plantRoutes(database, files))

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' })
  })

  if (claude) app.use('/mcp', claudeRoutes(database, claude))

  if (clientDir) app.use(serveClient(clientDir))

  const handleError: ErrorRequestHandler = (err, req, res, next) => {
    if (res.headersSent) return next(err)
    if (err instanceof RequestError) {
      const already = err instanceof AlreadyDone ? err.already : undefined
      return void res.status(err.status).json({ error: err.message, field: err.field, already })
    }
    if (err instanceof ZodError) {
      const [issue] = err.issues
      const field = issue?.path.join('.')
      const message = issue?.message ?? 'Invalid request'
      // Our own messages are full sentences; Zod's need the field's name to make sense.
      const error = field && issue?.code !== 'custom' ? `${field}: ${message}` : message
      return void res.status(400).json({ error, field: field || undefined })
    }
    // body-parser marks a bad request with its own 4xx status.
    const status = err?.status >= 400 && err?.status < 500 ? err.status : 500
    if (status === 500) req.log.error({ err }, 'request failed')
    res.status(status).json({ error: status === 500 ? 'Something went wrong' : 'Invalid request' })
  }
  app.use(handleError)

  return app
}
