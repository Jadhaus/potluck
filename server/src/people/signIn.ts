import type { Request, RequestHandler, Response } from 'express'
import type { Person } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'

export interface SignIn {
  /** The proven, lower-case email of whoever sent the request. Throws if there isn't one. */
  emailOf: (req: Request) => Promise<string>
  /** Always let in, so there's someone to invite the others. */
  ownerEmail: string
}

/** Whoever is signed in, or undefined when sign-in is off. */
export const personOf = (res: Response): Person | undefined => res.locals.person

/** For what belongs to one person, which there's none of without sign-in. */
export function signedIn(res: Response): Person {
  const person = personOf(res)
  if (!person) throw new RequestError(409, "Sign-in isn't set up on this Potluck.")
  return person
}

async function letOwnerIn(database: Database, email: string) {
  // The page asks for several things at once, so the first visit can get here more than once.
  await database.person.createMany({
    data: [{ id: shortId(), email, name: email.split('@')[0] || email }],
    skipDuplicates: true,
  })
  return database.person.update({ where: { email }, data: { removedAt: null } })
}

/** Lets in only people on the household's list. Being able to sign in isn't enough. */
export const requirePerson =
  (database: Database, { emailOf, ownerEmail }: SignIn): RequestHandler =>
  async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    const email = await emailOf(req)
    const found = await database.person.findFirst({ where: { email, removedAt: null } })
    const person = found ?? (email === ownerEmail ? await letOwnerIn(database, email) : null)
    if (!person) {
      throw new RequestError(403, `${email} isn't on this home's list. Ask someone who uses it to invite you.`)
    }
    res.locals.person = person
    next()
  }
