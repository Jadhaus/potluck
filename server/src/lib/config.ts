import { z } from 'zod'

const accessSettings = ['ACCESS_TEAM_DOMAIN', 'ACCESS_AUD', 'OWNER_EMAIL'] as const
// Docker passes a setting that was left blank as an empty string.
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional())

const configSchema = z.object({
  DATABASE_URL: z.string().min(1),
  // Not PORT: tools that launch the client set that to the client's own port.
  API_PORT: z.coerce.number().int().positive().default(3011),
  // This computer only, unless sign-in is on.
  API_HOST: z.string().min(1).default('127.0.0.1'),
  /** The built client, to serve it from here. In development, Vite serves it. */
  CLIENT_DIR: z.string().min(1).optional(),
  /** Where photos are kept. */
  PHOTOS_DIR: z.string().min(1).optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  // Sign-in through Cloudflare Access: all three, or none for no sign-in.
  ACCESS_TEAM_DOMAIN: optional(z.string().regex(/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/)),
  ACCESS_AUD: optional(z.string().min(1)),
  OWNER_EMAIL: optional(z.string().trim().toLowerCase().pipe(z.email())),
  // Claude's own way in, through an Access application of its own: both, or none for no Claude.
  CLAUDE_URL: optional(z.string().regex(/^https:\/\/[^/?#\s]+\/mcp$/)),
  CLAUDE_ACCESS_AUD: optional(z.string().min(1)),
  // Where plant sitters open their link, with no sign-in: an address of its own, or none for no links.
  SITTER_URL: optional(z.string().regex(/^(https:\/\/[^/?#\s]+|http:\/\/127\.0\.0\.1:\d+)$/)),
  // Home Assistant: the first two for room sensors, and the list too for a to-do list.
  HOME_ASSISTANT_URL: optional(z.string().regex(/^https?:\/\/[^/?#\s]+$/)),
  HOME_ASSISTANT_TOKEN: optional(z.string().min(1)),
  HOME_ASSISTANT_LIST: optional(z.string().regex(/^todo\.[a-z0-9_]+$/)),
}).superRefine((config, ctx) => {
  const { CLAUDE_URL, CLAUDE_ACCESS_AUD } = config
  if (Boolean(CLAUDE_URL) !== Boolean(CLAUDE_ACCESS_AUD)) {
    ctx.addIssue({ code: 'custom', path: [CLAUDE_URL ? 'CLAUDE_ACCESS_AUD' : 'CLAUDE_URL'], message: 'Missing' })
  }
  // The same application for both would let Claude's sign-in past its own limits, into the whole API.
  if (CLAUDE_ACCESS_AUD && CLAUDE_ACCESS_AUD === config.ACCESS_AUD) {
    ctx.addIssue({ code: 'custom', path: ['CLAUDE_ACCESS_AUD'], message: 'Same as ACCESS_AUD' })
  }
  // Everything at the sitter's address skips sign-in, so nothing else can live there.
  if (config.SITTER_URL && CLAUDE_URL && new URL(config.SITTER_URL).host === new URL(CLAUDE_URL).host) {
    ctx.addIssue({ code: 'custom', path: ['SITTER_URL'], message: 'Same as CLAUDE_URL' })
  }
  const { HOME_ASSISTANT_URL, HOME_ASSISTANT_TOKEN, HOME_ASSISTANT_LIST } = config
  if (HOME_ASSISTANT_URL || HOME_ASSISTANT_TOKEN || HOME_ASSISTANT_LIST) {
    for (const name of ['HOME_ASSISTANT_URL', 'HOME_ASSISTANT_TOKEN'] as const) {
      if (!config[name]) ctx.addIssue({ code: 'custom', path: [name], message: 'Missing' })
    }
  }
  const missing = accessSettings.filter((name) => !config[name])
  const nobodySignsIn = missing.length === accessSettings.length
  // Without sign-in, anyone who can reach it can read and change everything.
  if (nobodySignsIn && !CLAUDE_URL && ['127.0.0.1', '::1', 'localhost'].includes(config.API_HOST)) return
  // Half set up must stop the app, or it would quietly run with no sign-in.
  for (const name of missing) ctx.addIssue({ code: 'custom', path: [name], message: 'Missing' })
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
