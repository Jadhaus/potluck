import { z } from 'zod'

const configSchema = z.object({
  DATABASE_URL: z.string().min(1),
  // Not PORT: tools that launch the client set that to the client's own port.
  API_PORT: z.coerce.number().int().positive().default(3011),
  // This computer only, unless something in front of the app decides who gets in.
  API_HOST: z.string().min(1).default('127.0.0.1'),
  /** The built client, to serve it from here. In development, Vite serves it. */
  CLIENT_DIR: z.string().min(1).optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
})

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const result = configSchema.safeParse(env)
  if (!result.success) {
    // Names only: a value could be a password.
    const names = result.error.issues.map((issue) => issue.path.join('.')).join(', ')
    throw new Error(`Missing or invalid settings: ${names}. See server/.env.example.`)
  }
  return result.data
}
