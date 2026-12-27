import type { Health } from '@potluck/shared'
import express, { type ErrorRequestHandler } from 'express'
import { pino, type Logger } from 'pino'
import { pinoHttp } from 'pino-http'

interface AppOptions {
  /** Resolves when the database answers, rejects when it doesn't. */
  pingDatabase: () => Promise<void>
  logger?: Logger
}

export function createApp({ pingDatabase, logger = pino({ level: 'silent' }) }: AppOptions) {
  const app = express()
  app.disable('x-powered-by')
  app.use(pinoHttp({ logger, redact: ['req.headers.authorization', 'req.headers.cookie'] }))
  app.use(express.json())

  app.get('/api/health', async (req, res) => {
    try {
      await pingDatabase()
      res.json({ status: 'ok', database: 'connected' } satisfies Health)
    } catch (err) {
      req.log.error({ err }, 'database check failed')
      res.status(503).json({ status: 'error', database: 'unavailable' } satisfies Health)
    }
  })

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' })
  })

  const handleError: ErrorRequestHandler = (err, req, res, next) => {
    if (res.headersSent) return next(err)
    // body-parser marks a bad request with its own 4xx status.
    const status = err?.status >= 400 && err?.status < 500 ? err.status : 500
    if (status === 500) req.log.error({ err }, 'request failed')
    res.status(status).json({ error: status === 500 ? 'Something went wrong' : 'Invalid request' })
  }
  app.use(handleError)

  return app
}
