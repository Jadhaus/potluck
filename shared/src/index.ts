import { z } from 'zod'

/** What GET /api/health returns. The server, client and MCP server all use it. */
export const healthSchema = z.object({
  status: z.enum(['ok', 'error']),
  database: z.enum(['connected', 'unavailable']),
})

export type Health = z.infer<typeof healthSchema>

export * from './plants.js'
export * from './guide.js'
export * from './place.js'
export * from './fit.js'
export * from './air.js'
export * from './soil.js'
export * from './pole.js'
export * from './propagation.js'
export * from './people.js'
export * from './reminders.js'
export * from './supplies.js'
export * from './early.js'
export * from './problems.js'
