import { toNodeHandler } from '@modelcontextprotocol/node'
import { createMcpHandler } from '@modelcontextprotocol/server'
import { Router } from 'express'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import type { SignIn } from '../people/signIn.js'
import { claudeTools } from './tools.js'

export interface ClaudeSignIn {
  /**
   * The proven email of whoever Claude is signed in as. It must only accept sign-ins made for
   * Claude: one that also opened the rest of the API would get round what each person allows.
   */
  emailOf: SignIn['emailOf']
  /** The address people give Claude. */
  url: string
}

/** How the library's error starts when it turns down a stream of changes. */
const noStreams = 'subscriptions/listen refused'

/** Where Claude connects, speaking MCP. Each request is one person's, with what they allow now. */
export function claudeRoutes(database: Database, { emailOf }: ClaudeSignIn) {
  const router = Router()
  router.all('/', async (req, res) => {
    res.set('Cache-Control', 'private, no-store')
    const email = await emailOf(req)
    const person = await database.person.findFirst({ where: { email, removedAt: null } })
    if (!person) throw new RequestError(403, `${email} isn't on this home's list.`)
    if (person.claude === 'OFF') {
      throw new RequestError(403, 'Claude is off for you. In Potluck, choose your name, then Claude.')
    }
    // Another site can make a browser send a form here, but not JSON.
    if (req.method === 'POST' && !req.is('application/json')) {
      throw new RequestError(415, 'Send JSON.')
    }
    const handler = createMcpHandler(() => claudeTools(database, person, req.log), {
      // Claude asks for live changes every time it connects, so saying no isn't worth a warning.
      onerror: (err) =>
        req.log[err.message.startsWith(noStreams) ? 'debug' : 'warn']({ err }, 'Claude request refused'),
      // Nothing is ever announced, so a stream would only hold a connection open.
      maxSubscriptions: 0,
    })
    await toNodeHandler(handler)(req, res, req.body)
  })
  return router
}
