import {
  careDay,
  careInput,
  carePatch,
  containerInput,
  containerPatch,
  locationInput,
  moveInput,
  plantInput,
  plantPatch,
  poleSchedulePatch,
  postponeInput,
  schedulePatch,
  seasonSchema,
  poleJobs,
  soilCheckInput,
  type ContainerDetail,
  type ContainerInput,
} from '@potluck/shared'
import { Router } from 'express'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import type { PhotoFiles } from '../photos/files.js'
import { personOf } from '../people/signIn.js'
import { careOfPlant, containerCare, correctCare, lastWateringOf, logCare, removeCare, wateredOn } from './care.js'
import { nextCare } from './next.js'
import { bringBack, postpone } from './postpone.js'
import { checkSoil, readSoilChecks, removeSoilCheck, startOver } from './soil.js'
import { readSeason, setPoleSchedule, setSchedule, setSeason } from './schedule.js'
import {
  addPlant,
  checkLocation,
  checkNotFuture,
  checkOwner,
  correctStay,
  movePlant,
  removeContainer,
  removePlant,
  removeStay,
} from './moves.js'
import {
  containerDetailInclude,
  containerInclude,
  fromDay,
  photosNewestFirst,
  plantInclude,
  toCareEntry,
  toContainer,
  toContainerDetail,
  toLocation,
  toPlant,
  toPlantDetail,
} from './serialize.js'

/** A pot's light is one thing to the app and three columns in the database. */
function toColumns<T extends { light?: ContainerInput['light'] }>({ light, ...rest }: T) {
  if (light === undefined) return rest
  const { window = null, distance = null, growLightHours = null } = light ?? {}
  return { ...rest, window, windowDistance: distance, growLightHours }
}

/** A pot's moss pole, as its own row. Its schedule stays, unless the pole is gone. */
function poleRow(pole: NonNullable<ContainerInput['pole']>) {
  if (pole.addedOn) checkNotFuture(pole.addedOn, 'addedOn')
  return { ...pole, addedOn: pole.addedOn && fromDay(pole.addedOn) }
}

export function plantRoutes(database: Database, files: PhotoFiles) {
  const router = Router()

  async function plantDetail(id: string) {
    const plant = await database.plant.findUnique({ where: { id }, include: plantInclude })
    if (!plant) throw new RequestError(404, "That plant doesn't exist.")
    const [care, next, season, checks, photos] = await Promise.all([
      careOfPlant(database, id, plant.placements),
      nextCare(database),
      readSeason(database),
      readSoilChecks(database),
      database.photo.findMany({ where: { plantId: id }, orderBy: photosNewestFirst }),
    ])
    return toPlantDetail(plant, care, next.get(id), season, checks, photos)
  }

  async function containerDetail(id: string) {
    const container = await database.container.findUnique({
      where: { id },
      include: containerDetailInclude,
    })
    if (!container) throw new RequestError(404, "That pot doesn't exist.")
    const [care, next] = await Promise.all([containerCare(database, id), nextCare(database)])
    return toContainerDetail(container, care, next.get(id))
  }

  router.get('/locations', async (_req, res) => {
    const locations = await database.location.findMany({ orderBy: { name: 'asc' } })
    res.json(locations.map(toLocation))
  })

  router.post('/locations', async (req, res) => {
    const input = locationInput.parse(req.body)
    // One statement, so two people adding the same name can't both succeed.
    const [location] = await database.location.createManyAndReturn({
      data: [{ id: shortId(), ...input }],
      skipDuplicates: true,
    })
    if (!location) throw new RequestError(409, 'There is already a location with that name.', 'name')
    res.status(201).json(toLocation(location))
  })

  router.get('/containers', async (_req, res) => {
    const [containers, next] = await Promise.all([
      database.container.findMany({ orderBy: { createdAt: 'asc' }, include: containerInclude }),
      nextCare(database),
    ])
    res.json(containers.map((container) => toContainer(container, next.get(container.id))))
  })

  router.post('/containers', async (req, res) => {
    const { pole, ...input } = containerInput.parse(req.body)
    await checkLocation(database, input.locationId)
    const { id } = await database.container.create({
      data: {
        id: shortId(),
        ...toColumns(input),
        ...(pole && { pole: { create: poleRow(pole) } }),
      },
    })
    res.status(201).json(await containerDetail(id))
  })

  router.get('/containers/:id', async (req, res) => {
    res.json(await containerDetail(req.params.id))
  })

  router.patch('/containers/:id', async (req, res) => {
    const { id } = req.params
    const { pole, ...patch } = containerPatch.parse(req.body)
    const before = await containerDetail(id)
    await checkLocation(database, patch.locationId)
    const moved =
      patch.locationId !== undefined && patch.locationId !== (before.location?.id ?? null)
    // The light was the old spot's, so it can't come along unless someone says so.
    const data = toColumns(moved ? { light: null, ...patch } : patch)
    const row = pole && poleRow(pole)
    await database.$transaction([
      database.container.update({
        where: { id },
        data: { ...data, ...(row && { pole: { upsert: { create: row, update: row } } }) },
      }),
      ...(pole === null
        ? [
            database.mossPole.deleteMany({ where: { containerId: id } }),
            // A new pole must not start out put off.
            database.postponement.deleteMany({ where: { containerId: id, kind: { in: [...poleJobs] } } }),
          ]
        : []),
    ])
    // What was learned was about the pot as it was, and would count what's new twice.
    const after = await containerDetail(id)
    const facts = ({ diameterMm, material, soilMix, light, location }: ContainerDetail) =>
      JSON.stringify([diameterMm, material, soilMix, light, location?.id])
    if (facts(after) !== facts(before)) await startOver(database, id)
    res.json(await containerDetail(id))
  })

  router.patch('/containers/:id/pole-schedule', async (req, res) => {
    const { id } = req.params
    await setPoleSchedule(database, id, poleSchedulePatch.parse(req.body))
    res.json(await containerDetail(id))
  })

  router.delete('/containers/:id', async (req, res) => {
    await removeContainer(database, req.params.id)
    res.json({ id: req.params.id })
  })

  router.post('/containers/:id/soil-checks', async (req, res) => {
    const input = soilCheckInput.parse(req.body)
    res.status(201).json(await checkSoil(database, req.params.id, input, personOf(res)?.id))
  })

  /** Back to the guide's days, as fitted to the pot. */
  router.delete('/containers/:id/soil-checks', async (req, res) => {
    await startOver(database, req.params.id)
    res.json({ id: req.params.id })
  })

  router.delete('/soil-checks/:id', async (req, res) => {
    await removeSoilCheck(database, req.params.id)
    res.json({ id: req.params.id })
  })

  router.get('/plants', async (_req, res) => {
    const [plants, next, season, checks] = await Promise.all([
      database.plant.findMany({ orderBy: { createdAt: 'asc' }, include: plantInclude }),
      nextCare(database),
      readSeason(database),
      readSoilChecks(database),
    ])
    // Few plants have no pot, so one small query each is fine.
    res.json(
      await Promise.all(
        plants.map(async (plant) => {
          const inPot = plant.placements.some((stay) => !stay.endedOn && stay.containerId)
          const care = inPot ? [] : await lastWateringOf(database, plant.id, plant.placements)
          return toPlant(plant, care, next.get(plant.id), season, checks)
        }),
      ),
    )
  })

  router.post('/plants', async (req, res) => {
    const id = await addPlant(database, plantInput.parse(req.body))
    res.status(201).json(await plantDetail(id))
  })

  router.get('/plants/:id', async (req, res) => {
    res.json(await plantDetail(req.params.id))
  })

  router.patch('/plants/:id', async (req, res) => {
    const { id } = req.params
    const data = plantPatch.parse(req.body)
    const before = await plantDetail(id)
    const { nickname, species } = { ...before, ...data }
    if (!nickname && !species) {
      throw new RequestError(400, 'Give the plant a nickname or a species.', 'nickname')
    }
    await checkOwner(database, data.ownerId)
    await database.plant.update({ where: { id }, data })
    // What was learned was how far off the old guide's days were.
    const potId = before.placement?.container?.id
    if (potId && data.guide !== undefined && data.guide !== before.guide) {
      await startOver(database, potId)
    }
    res.json(await plantDetail(id))
  })

  router.patch('/plants/:id/schedule', async (req, res) => {
    const { id } = req.params
    await setSchedule(database, id, schedulePatch.parse(req.body))
    res.json(await plantDetail(id))
  })

  router.post('/plants/:id/moves', async (req, res) => {
    const { id } = req.params
    await movePlant(database, id, moveInput.parse(req.body))
    res.status(201).json(await plantDetail(id))
  })

  router.patch('/plants/:id/stays/:stayId', async (req, res) => {
    const { id, stayId } = req.params
    await correctStay(database, id, stayId, moveInput.parse(req.body))
    res.json(await plantDetail(id))
  })

  router.delete('/plants/:id/stays/:stayId', async (req, res) => {
    const { id, stayId } = req.params
    await removeStay(database, id, stayId)
    res.json(await plantDetail(id))
  })

  router.delete('/plants/:id', async (req, res) => {
    const photos = await removePlant(database, req.params.id)
    await Promise.all(photos.map(files.remove))
    res.json({ id: req.params.id })
  })

  router.get('/season', async (_req, res) => {
    res.json(await readSeason(database))
  })

  router.put('/season', async (req, res) => {
    res.json(await setSeason(database, seasonSchema.parse(req.body)))
  })

  router.post('/postponements', async (req, res) => {
    res.status(201).json(await postpone(database, postponeInput.parse(req.body)))
  })

  router.delete('/postponements/:id', async (req, res) => {
    await bringBack(database, req.params.id)
    res.json({ id: req.params.id })
  })

  router.get('/care/watered', async (req, res) => {
    res.json(await wateredOn(database, careDay.parse(req.query).on))
  })

  router.post('/care', async (req, res) => {
    const saved = await logCare(database, careInput.parse(req.body), personOf(res)?.id)
    res.status(201).json(saved.map(toCareEntry))
  })

  router.patch('/care/:id', async (req, res) => {
    const entry = await correctCare(database, req.params.id, carePatch.parse(req.body))
    res.json(toCareEntry(entry))
  })

  router.delete('/care/:id', async (req, res) => {
    await removeCare(database, req.params.id)
    res.json({ id: req.params.id })
  })

  return router
}
