import {
  isGuideKey,
  suggestSoil,
  wateringHabit,
  wateringKinds,
  type FreshSoilInput,
  type Recipe,
  type RecipeInput,
  type SoilMix,
  type SoilSuggestion,
} from '@potluck/shared'
import { Prisma } from '../generated/prisma/client.js'
import type { Database } from '../lib/database.js'
import { RequestError } from '../lib/errors.js'
import { shortId } from '../lib/shortId.js'
import { careOfPlant, saveCare, type By } from './care.js'
import { readSeason } from './schedule.js'
import { toDay, toSchedule, roomInclude } from './serialize.js'
import { readSoilChecks } from './soil.js'

const include = { parts: { orderBy: { position: 'asc' } } } satisfies Prisma.SoilRecipeInclude

const toRecipe = (row: Prisma.SoilRecipeGetPayload<{ include: typeof include }>): Recipe => ({
  id: row.id,
  name: row.name,
  mix: row.mix,
  parts: row.parts.map(({ name, parts }) => ({ name, parts })),
  notes: row.notes,
})

const gone = () => new RequestError(404, "That recipe doesn't exist any more. Reload the page.", 'soilMix')

export async function listRecipes(database: Database): Promise<Recipe[]> {
  const rows = await database.soilRecipe.findMany({ orderBy: { name: 'asc' }, include })
  return rows.map(toRecipe)
}

const rowsFor = (parts: RecipeInput['parts']) => parts.map((part, position) => ({ ...part, position }))

/** Two people can add the same name at once, so the database has the last word. */
async function named<T>(save: () => Promise<T>): Promise<T> {
  try {
    return await save()
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new RequestError(409, 'There is already a recipe with that name.', 'name')
    }
    throw err
  }
}

export const addRecipe = (database: Database, { parts, ...input }: RecipeInput) =>
  named(async () =>
    toRecipe(
      await database.soilRecipe.create({
        data: { id: shortId(), ...input, parts: { create: rowsFor(parts) } },
        include,
      }),
    ),
  )

/** Pots with this recipe follow it when it dries like another mix, and what they learned starts over. */
export const editRecipe = (database: Database, id: string, { parts, ...input }: RecipeInput) =>
  named(() =>
    database.$transaction(async (tx) => {
      const before = await tx.soilRecipe.findUnique({ where: { id } })
      if (!before) throw gone()
      const row = await tx.soilRecipe.update({
        where: { id },
        data: { ...input, parts: { deleteMany: {}, create: rowsFor(parts) } },
        include,
      })
      if (before.mix !== input.mix) {
        await tx.container.updateMany({
          where: { recipeId: id },
          data: { soilMix: input.mix, learnFrom: new Date() },
        })
      }
      return toRecipe(row)
    }),
  )

/** Its pots keep how fast they dry, without the name. */
export async function removeRecipe(database: Database, id: string) {
  const { count } = await database.soilRecipe.deleteMany({ where: { id } })
  if (count === 0) throw gone()
}

/** A recipe decides the mix, and choosing a mix by itself forgets the recipe. */
export async function mixFor(
  database: Pick<Prisma.TransactionClient, 'soilRecipe'>,
  { soilMix, recipeId }: { soilMix?: SoilMix | null; recipeId?: string | null },
) {
  if (recipeId) {
    const recipe = await database.soilRecipe.findUnique({ where: { id: recipeId } })
    if (!recipe) throw gone()
    return { recipeId, soilMix: recipe.mix }
  }
  return soilMix !== undefined || recipeId === null ? { recipeId: null } : {}
}

/** Logs that the soil was changed, and saves what it is now. */
export async function changeSoil(
  database: Database,
  containerId: string,
  { on, soilMix, recipeId, diameterMm }: FreshSoilInput,
  by?: By,
) {
  await database.$transaction(async (tx) => {
    await saveCare(tx, { to: [{ kind: 'CONTAINER', containerId }], kinds: ['FRESH_SOIL'], on }, by)
    await tx.container.update({
      where: { id: containerId },
      data: {
        soilMix,
        ...(await mixFor(tx, { soilMix, recipeId })),
        ...(diameterMm && { diameterMm }),
        // What was learned was about the old soil.
        learnFrom: new Date(),
      },
    })
  })
}

/** Which mix suits a pot, from what's in it, the pot itself and how it has been watered. */
export async function soilFor(database: Database, containerId: string): Promise<SoilSuggestion | null> {
  const [pot, season, checks] = await Promise.all([
    database.container.findUnique({
      where: { id: containerId },
      include: {
        location: roomInclude,
        placements: {
          where: { endedOn: null },
          orderBy: [{ startedOn: 'asc' }, { createdAt: 'asc' }],
          include: { plant: { include: { schedules: true, propagation: true, placements: true } } },
        },
      },
    }),
    readSeason(database),
    readSoilChecks(database),
  ])
  if (!pot) throw new RequestError(404, "That pot doesn't exist.")
  const learned = checks.get(containerId)?.learned ?? 0
  const plants = await Promise.all(
    pot.placements
      // What a cutting roots in was chosen when it was started.
      .filter(({ plant }) => !plant.propagation || plant.propagation.pottedOn)
      .map(async ({ plant }) => {
        const care = await careOfPlant(database, plant.id, plant.placements)
        const waterings = care.filter(({ kind }) => wateringKinds.some((one) => one === kind))
        const { schedule } = toSchedule(plant, pot, season, learned, null)
        return {
          id: plant.id,
          guide: isGuideKey(plant.guide) ? plant.guide : null,
          habit: wateringHabit(waterings.map(({ doneOn }) => toDay(doneOn)), schedule.WATER),
        }
      }),
  )
  return suggestSoil({ plants, pot, learned })
}
