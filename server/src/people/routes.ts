import { claudeInput, myPlantsInput, nameInput, personInput, type ClaudeSettings, type Person as ApiPerson } from '@potluck/shared'
import { Router, type Response } from 'express'
import type { Person } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { personOf, type SignIn } from './signIn.js'

const toPerson = ({ id, name, email }: Person): ApiPerson => ({ id, name, email })

/** Without sign-in nobody can prove who they are, so there's no list to manage. */
function signedIn(res: Response): Person {
  const person = personOf(res)
  if (!person) throw new RequestError(409, "Sign-in isn't set up on this Potluck.")
  return person
}

export function peopleRoutes(
  database: Database,
  signIn?: SignIn,
  /** The address Claude connects to, if it's set up. */
  claudeUrl?: string,
) {
  const router = Router()

  router.get('/me', (_req, res) => {
    const person = personOf(res)
    res.json(person ? toPerson(person) : null)
  })

  router.patch('/me', async (req, res) => {
    const { id } = signedIn(res)
    res.json(toPerson(await database.person.update({ where: { id }, data: nameInput.parse(req.body) })))
  })

  const claudeOf = ({ claude }: Person): ClaudeSettings =>
    claudeUrl ? { access: claude, url: claudeUrl } : null

  router.get('/me/claude', (_req, res) => {
    res.json(claudeOf(signedIn(res)))
  })

  router.patch('/me/claude', async (req, res) => {
    const { id } = signedIn(res)
    const { access } = claudeInput.parse(req.body)
    if (!claudeUrl) throw new RequestError(409, "This Potluck isn't set up for Claude.")
    res.json(claudeOf(await database.person.update({ where: { id }, data: { claude: access } })))
  })

  router.patch('/me/plants', async (req, res) => {
    const { id } = signedIn(res)
    const { add, remove } = myPlantsInput.parse(req.body)
    await database.$transaction([
      database.plant.updateMany({ where: { id: { in: add } }, data: { ownerId: id } }),
      // Someone else may have taken one since the page loaded, and that stays theirs.
      database.plant.updateMany({ where: { id: { in: remove }, ownerId: id }, data: { ownerId: null } }),
    ])
    res.json({ id })
  })

  router.get('/people', async (_req, res) => {
    signedIn(res)
    const people = await database.person.findMany({
      where: { removedAt: null },
      orderBy: { createdAt: 'asc' },
    })
    res.json(people.map(toPerson))
  })

  router.post('/people', async (req, res) => {
    signedIn(res)
    const { name, email } = personInput.parse(req.body)
    const [added] = await database.person.createManyAndReturn({
      data: [{ id: shortId(), name, email }],
      skipDuplicates: true,
    })
    // Someone who was removed comes back as the same person, with their past care.
    const [person] = added
      ? [added]
      : await database.person.updateManyAndReturn({
          where: { email, removedAt: { not: null } },
          data: { name, removedAt: null },
        })
    if (!person) throw new RequestError(409, 'Someone here already uses that address.', 'email')
    res.status(201).json(toPerson(person))
  })

  router.delete('/people/:id', async (req, res) => {
    const { id } = req.params
    if (id === signedIn(res).id) throw new RequestError(409, "You can't remove yourself.")
    const person = await database.person.findFirst({ where: { id, removedAt: null } })
    if (!person) throw new RequestError(404, "That person isn't on the list.")
    if (person.email === signIn?.ownerEmail) {
      throw new RequestError(409, `${person.name} set up this Potluck, so they can't be removed.`)
    }
    await database.person.update({ where: { id }, data: { removedAt: new Date(), claude: 'OFF' } })
    res.json({ id })
  })

  return router
}
