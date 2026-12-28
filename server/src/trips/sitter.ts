import { cuttingDryness, houseplant, isGuideKey, sitDone, type Sit } from '@potluck/shared'
import { Router, type Request } from 'express'
import type { Prisma, Trip } from '../generated/prisma/client.js'
import { serveClient } from '../lib/client.js'
import type { Database } from '../lib/database.js'
import { AlreadyDone, RequestError } from '../lib/errors.js'
import type { PhotoFiles } from '../photos/files.js'
import { logCare } from '../plants/care.js'
import { fromDay, isJar, mediumOf, togetherInclude } from '../plants/serialize.js'
import { findBySitterKey, planTrip } from './trips.js'

const here = { endedOn: null } satisfies Prisma.PlacementWhereInput
const plantInclude = {
  propagation: true,
  photos: { orderBy: [{ takenOn: 'desc' }, { createdAt: 'desc' }], take: 1 },
} satisfies Prisma.PlantInclude
const stayInclude = {
  location: true,
  container: { include: { location: true, placements: togetherInclude } },
  plant: { include: plantInclude },
} satisfies Prisma.PlacementInclude

/** Only what the sitter needs: what to water from today on, and what they ticked today. */
async function readSit(database: Database, trip: Trip): Promise<Sit> {
  const { startsOn, endsOn, today, waterings } = await planTrip(database, trip)
  const ticked = await database.careEntry.findMany({
    where: { source: 'SITTER', doneOn: fromDay(today) },
    orderBy: { createdAt: 'asc' },
  })
  const done = new Map(ticked.map(({ id, containerId, plantId }) => [containerId ?? plantId ?? '', id]))
  const needed = waterings.filter(({ away }) => away.length > 0)
  const ids = [...new Set([...needed.map(({ id }) => id), ...done.keys()])]
  const [stays, last] = await Promise.all([
    database.placement.findMany({
      where: { ...here, OR: [{ containerId: { in: ids } }, { containerId: null, plantId: { in: ids } }] },
      orderBy: [{ startedOn: 'asc' }, { createdAt: 'asc' }],
      include: stayInclude,
    }),
    database.careEntry.findMany({
      where: {
        kind: 'WATER',
        amountMl: { not: null },
        OR: [{ containerId: { in: ids } }, { plantId: { in: ids } }],
      },
      orderBy: [{ doneOn: 'desc' }, { createdAt: 'desc' }],
      distinct: ['containerId', 'plantId'],
    }),
  ])

  const tasks = ids.flatMap((id): Sit['tasks'] => {
    const together = stays.filter(({ containerId, plantId }) => (containerId ?? plantId) === id)
    const [first] = together
    if (!first) return []
    const { container } = first
    const plan = needed.find((one) => one.id === id)
    const jar = !container || isJar(first)
    // In a shared pot, the plant that needs it first says how the soil should feel.
    const thirsty = together.find(({ plantId }) => plantId === plan?.due.plantId) ?? first
    const key = thirsty.plant.guide
    const guide = isGuideKey(key) ? houseplant(key) : undefined
    const dryness = mediumOf(thirsty.plant.propagation, thirsty)
      ? cuttingDryness
      : (plan?.due.winterNow && guide?.winterDryness) || guide?.dryness
    return [
      {
        id,
        job: jar ? 'CHANGE_WATER' : 'WATER',
        pot: container && {
          name: container.name,
          type: container.type,
          material: container.material,
          diameterMm: container.diameterMm,
        },
        room: (container ?? first).location?.name ?? null,
        plants: together.map(({ plant: { nickname, species, photos } }) => ({
          nickname,
          species,
          photo: photos[0]?.id ?? null,
        })),
        when: (!jar && dryness?.when) || null,
        amountMl: jar ? null : (last.find((entry) => (entry.containerId ?? entry.plantId) === id)?.amountMl ?? null),
        days: plan?.away ?? [],
        done: done.get(id) ?? null,
      },
    ]
  })
  return { startsOn, endsOn, today, notes: trip.sitterNotes, tasks }
}

/**
 * The sitter's own address. It skips sign-in, so it has only their page, and an API where the
 * secret from their link opens one trip's tasks.
 */
export function sitterSite(database: Database, files: PhotoFiles, clientDir?: string) {
  const router = Router()
  router.use((_req, res, next) => {
    res.set({
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
    })
    next()
  })

  /** The secret comes in a header, never in the address. */
  async function open(req: Request) {
    const key = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization ?? '')?.[1]
    const trip = key ? await findBySitterKey(database, key) : null
    // The same answer for a wrong, old or turned off link.
    if (!trip) throw new RequestError(404, 'This link is no longer in use.')
    return { trip, sit: await readSit(database, trip) }
  }

  router.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    next()
  })

  router.get('/api/sit', async (req, res) => {
    res.json((await open(req)).sit)
  })

  router.post('/api/sit/done', async (req, res) => {
    const { trip, sit } = await open(req)
    const { id } = sitDone.parse(req.body)
    const task = sit.tasks.find((task) => task.id === id)
    // Already ticked on another phone, or watered by someone here.
    if (task && !task.done && sit.today > sit.startsOn && task.days[0] === sit.today) {
      const to = task.pot ? { kind: 'CONTAINER' as const, containerId: id } : { kind: 'PLANT' as const, plantId: id }
      try {
        await logCare(database, { to: [to], kinds: ['WATER'], on: sit.today }, { source: 'SITTER' })
      } catch (err) {
        // Its details name who did it, so they stay here. The fresh list says enough.
        if (!(err instanceof AlreadyDone)) throw err
      }
    }
    res.json(await readSit(database, trip))
  })

  // Only what a sitter ticked, and only on the same day.
  router.delete('/api/sit/done/:entry', async (req, res) => {
    const { trip, sit } = await open(req)
    await database.careEntry.deleteMany({
      where: { id: req.params.entry, source: 'SITTER', doneOn: fromDay(sit.today) },
    })
    res.json(await readSit(database, trip))
  })

  router.get('/api/sit/photos/:id', async (req, res) => {
    const { sit } = await open(req)
    const { id } = req.params
    if (!sit.tasks.some(({ plants }) => plants.some(({ photo }) => photo === id))) {
      throw new RequestError(404, "That photo isn't here.")
    }
    res.sendFile(files.path(id, 'small'), { cacheControl: false }, (err) => {
      if (!err || res.headersSent) return
      req.log.error({ err }, 'photo file missing')
      res.status(404).json({ error: "That photo's file is missing." })
    })
  })

  if (clientDir) router.use(serveClient(clientDir, '/sit'))
  // Nothing falls through to the rest of Potluck.
  router.use((_req, res) => {
    res.status(404).json({ error: 'Not found' })
  })
  return router
}
