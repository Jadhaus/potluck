import {
  careDay,
  careInput,
  cuttingsInput,
  endingInput,
  freshSoilInput,
  plantCareInput,
  carePatch,
  containerInput,
  containerPatch,
  locationInput,
  moveInput,
  plantInput,
  plantPatch,
  poleSchedulePatch,
  parentsInput,
  postponeInput,
  potUpInput,
  propagationPatch,
  recipeInput,
  supplyInput,
  supplyPatch,
  schedulePatch,
  growthInput,
  nearbyInput,
  problemEdit,
  problemEnding,
  problemInput,
  treatmentInput,
  seasonSchema,
  soilCheckInput,
} from '@potluck/shared'
import { Router } from 'express'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import type { PhotoFiles } from '../photos/files.js'
import { personOf } from '../people/signIn.js'
import { addContainer, editContainer, editPlant } from './changes.js'
import { correctCare, logCare, removeCare, wateredOn } from './care.js'
import { addRecipe, changeSoil, editRecipe, listRecipes, removeRecipe, soilFor } from './mixes.js'
import { addSupply, editSupply, listSupplies, removeSupply } from './supplies.js'
import { bringBack, postpone } from './postpone.js'
import {
  addCuttings,
  bringPlantBack,
  changeParents,
  endPlant,
  potUp,
  removePropagation,
  setPropagation,
} from './propagation.js'
import {
  addProblem,
  checkNearby,
  editProblem,
  endProblem,
  removeProblem,
  removeTreatment,
  reopenProblem,
  stillThere,
  treat,
} from './problems.js'
import { checkSoil, removeSoilCheck, startOver } from './soil.js'
import { readSeason, setGrowth, setPoleSchedule, setSchedule, setSeason } from './schedule.js'
import { addPlant, correctStay, movePlant, removeContainer, removePlant, removeStay } from './moves.js'
import { toCareEntry, roomInclude, toLocation } from './serialize.js'
import { containerDetail, listContainers, listPastPlants, listPlants, plantDetail } from './views.js'

export function plantRoutes(database: Database, files: PhotoFiles) {
  const router = Router()

  router.get('/locations', async (_req, res) => {
    const locations = await database.location.findMany({ ...roomInclude, orderBy: { name: 'asc' } })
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
    res.json(await listContainers(database))
  })

  router.post('/containers', async (req, res) => {
    res.status(201).json(await addContainer(database, containerInput.parse(req.body)))
  })

  router.get('/containers/:id', async (req, res) => {
    res.json(await containerDetail(database, req.params.id))
  })

  router.patch('/containers/:id', async (req, res) => {
    res.json(await editContainer(database, req.params.id, containerPatch.parse(req.body)))
  })

  router.patch('/containers/:id/pole-schedule', async (req, res) => {
    const { id } = req.params
    await setPoleSchedule(database, id, poleSchedulePatch.parse(req.body))
    res.json(await containerDetail(database, id))
  })

  router.delete('/containers/:id', async (req, res) => {
    await removeContainer(database, req.params.id)
    res.json({ id: req.params.id })
  })

  router.post('/containers/:id/soil-checks', async (req, res) => {
    const input = soilCheckInput.parse(req.body)
    res.status(201).json(await checkSoil(database, req.params.id, input, { personId: personOf(res)?.id }))
  })

  /** Back to the guide's days, as fitted to the pot. */
  router.delete('/containers/:id/soil-checks', async (req, res) => {
    await startOver(database, req.params.id)
    res.json({ id: req.params.id })
  })

  /** Which mix suits it. */
  router.get('/containers/:id/soil-suggestion', async (req, res) => {
    res.json(await soilFor(database, req.params.id))
  })

  router.post('/containers/:id/fresh-soil', async (req, res) => {
    const { id } = req.params
    await changeSoil(database, id, freshSoilInput.parse(req.body), { personId: personOf(res)?.id })
    res.status(201).json(await containerDetail(database, id))
  })

  router.get('/soil-recipes', async (_req, res) => {
    res.json(await listRecipes(database))
  })

  router.post('/soil-recipes', async (req, res) => {
    res.status(201).json(await addRecipe(database, recipeInput.parse(req.body)))
  })

  router.put('/soil-recipes/:id', async (req, res) => {
    res.json(await editRecipe(database, req.params.id, recipeInput.parse(req.body)))
  })

  router.delete('/soil-recipes/:id', async (req, res) => {
    await removeRecipe(database, req.params.id)
    res.json({ id: req.params.id })
  })

  router.get('/supplies', async (_req, res) => {
    res.json(await listSupplies(database))
  })

  router.post('/supplies', async (req, res) => {
    res.status(201).json(await addSupply(database, supplyInput.parse(req.body)))
  })

  router.patch('/supplies/:id', async (req, res) => {
    res.json(await editSupply(database, req.params.id, supplyPatch.parse(req.body)))
  })

  router.delete('/supplies/:id', async (req, res) => {
    res.json(await removeSupply(database, req.params.id))
  })

  router.delete('/soil-checks/:id', async (req, res) => {
    await removeSoilCheck(database, req.params.id)
    res.json({ id: req.params.id })
  })

  router.get('/plants', async (_req, res) => {
    res.json(await listPlants(database))
  })

  router.post('/plants', async (req, res) => {
    const id = await addPlant(database, plantInput.parse(req.body))
    res.status(201).json(await plantDetail(database, id))
  })

  router.get('/plants/past', async (_req, res) => {
    res.json(await listPastPlants(database))
  })

  router.post('/cuttings', async (req, res) => {
    const ids = await addCuttings(database, cuttingsInput.parse(req.body))
    res.status(201).json(await Promise.all(ids.map((id) => plantDetail(database, id))))
  })

  router.patch('/plants/:id/propagation', async (req, res) => {
    const { id } = req.params
    await setPropagation(database, id, propagationPatch.parse(req.body))
    res.json(await plantDetail(database, id))
  })

  router.delete('/plants/:id/propagation', async (req, res) => {
    const { id } = req.params
    await removePropagation(database, id)
    res.json(await plantDetail(database, id))
  })

  router.put('/plants/:id/parents', async (req, res) => {
    const { id } = req.params
    await changeParents(database, id, parentsInput.parse(req.body))
    res.json(await plantDetail(database, id))
  })

  router.post('/plants/:id/pot-up', async (req, res) => {
    const { id } = req.params
    await potUp(database, id, potUpInput.parse(req.body), { personId: personOf(res)?.id })
    res.json(await plantDetail(database, id))
  })

  router.post('/plants/:id/problems', async (req, res) => {
    const { id } = req.params
    await addProblem(database, id, problemInput.parse(req.body), { personId: personOf(res)?.id })
    res.status(201).json(await plantDetail(database, id))
  })

  router.put('/problems/:id', async (req, res) => {
    const plantId = await editProblem(database, req.params.id, problemEdit.parse(req.body))
    res.json(await plantDetail(database, plantId))
  })

  router.delete('/problems/:id', async (req, res) => {
    res.json(await plantDetail(database, await removeProblem(database, req.params.id)))
  })

  router.post('/problems/:id/treatments', async (req, res) => {
    const { on } = treatmentInput.parse(req.body)
    const plantId = await treat(database, req.params.id, on, { personId: personOf(res)?.id })
    res.status(201).json(await plantDetail(database, plantId))
  })

  router.delete('/treatments/:id', async (req, res) => {
    res.json(await plantDetail(database, await removeTreatment(database, req.params.id)))
  })

  router.put('/problems/:id/ending', async (req, res) => {
    const plantId = await endProblem(database, req.params.id, problemEnding.parse(req.body))
    res.json(await plantDetail(database, plantId))
  })

  router.delete('/problems/:id/ending', async (req, res) => {
    res.json(await plantDetail(database, await reopenProblem(database, req.params.id)))
  })

  router.post('/problems/:id/still-there', async (req, res) => {
    res.json(await plantDetail(database, await stillThere(database, req.params.id)))
  })

  router.post('/problems/:id/nearby', async (req, res) => {
    const [plantId] = await checkNearby(database, req.params.id, nearbyInput.parse(req.body))
    res.json(await plantDetail(database, plantId!))
  })

  router.put('/plants/:id/ending', async (req, res) => {
    const { id } = req.params
    await endPlant(database, id, endingInput.parse(req.body))
    res.json(await plantDetail(database, id))
  })

  router.delete('/plants/:id/ending', async (req, res) => {
    const { id } = req.params
    await bringPlantBack(database, id)
    res.json(await plantDetail(database, id))
  })

  router.get('/plants/:id', async (req, res) => {
    res.json(await plantDetail(database, req.params.id))
  })

  router.patch('/plants/:id', async (req, res) => {
    res.json(await editPlant(database, req.params.id, plantPatch.parse(req.body)))
  })

  router.patch('/plants/:id/schedule', async (req, res) => {
    const { id } = req.params
    await setSchedule(database, id, schedulePatch.parse(req.body))
    res.json(await plantDetail(database, id))
  })

  router.post('/plants/:id/moves', async (req, res) => {
    const { id } = req.params
    await movePlant(database, id, moveInput.parse(req.body))
    res.status(201).json(await plantDetail(database, id))
  })

  router.patch('/plants/:id/stays/:stayId', async (req, res) => {
    const { id, stayId } = req.params
    await correctStay(database, id, stayId, moveInput.parse(req.body))
    res.json(await plantDetail(database, id))
  })

  router.delete('/plants/:id/stays/:stayId', async (req, res) => {
    const { id, stayId } = req.params
    await removeStay(database, id, stayId)
    res.json(await plantDetail(database, id))
  })

  router.delete('/plants/:id', async (req, res) => {
    const photos = await removePlant(database, req.params.id)
    await Promise.all(photos.map(files.remove))
    res.json({ id: req.params.id })
  })

  router.put('/plants/:id/growth', async (req, res) => {
    const input = growthInput.parse(req.body)
    await setGrowth(database, req.params.id, input, await readSeason(database))
    res.json(await plantDetail(database, req.params.id))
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
    const input = (req.body?.withPot ? plantCareInput : careInput).parse(req.body)
    const saved = await logCare(database, input, { personId: personOf(res)?.id })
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
