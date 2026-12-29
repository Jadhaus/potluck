import {
  alreadySchema,
  careEntrySchema,
  claudeSchema,
  containerDetailSchema,
  containerSchema,
  locationSchema,
  photoSchema,
  recipeSchema,
  meSchema,
  personSchema,
  reminderSchema,
  roomSensorsSchema,
  plantDetailSchema,
  plantSchema,
  seasonSchema,
  soilCheckSchema,
  soilSuggestionSchema,
  supplySchema,
  tripSchema,
  type Already,
  type CareInput,
  type CarePatch,
  type ClaudeAccess,
  type ContainerInput,
  type ContainerPatch,
  type CuttingsInput,
  type EndingInput,
  type FreshSoilInput,
  type LocationInput,
  type NearbyInput,
  type ProblemEdit,
  type ProblemEnding,
  type ProblemInput,
  type MoveInput,
  type MyPlantsInput,
  type PersonInput,
  type PlantCareInput,
  type PlantInput,
  type PlantPatch,
  type PoleSchedulePatch,
  type PostponeInput,
  type PotUpInput,
  type ParentsInput,
  type PropagationPatch,
  type RecipeInput,
  type ReminderInput,
  type RoomSensorsInput,
  type SitterInput,
  type TripInput,
  type SupplyInput,
  type SupplyPatch,
  type SchedulePatch,
  type GrowthInput,
  type Season,
  type SoilCheckInput,
} from '@potluck/shared'
import { z } from 'zod'

/**
 * Says when the sign-in stops counting, whichever request finds out: 'ended' if it ran out, and
 * 'refused', with the reason, if this person isn't let in.
 */
export const signIn = new EventTarget()

/** An error whose message can be shown as it is. */
export class ApiError extends Error {
  constructor(
    message: string,
    /** The input it's about, if it's about one. */
    readonly field?: string,
    /** What was already done that day, if that's why. */
    readonly already?: Already,
  ) {
    super(message)
  }
}

const idOnly = z.object({ id: z.string() })
const errorBody = z.object({ error: z.string(), field: z.string().optional(), already: alreadySchema.optional() })

/** A file is sent as it is, and anything else as JSON. */
async function call<T>(
  schema: z.ZodType<T>,
  path: string,
  body?: object,
  method = body ? 'POST' : 'GET',
): Promise<T> {
  let response: Response
  let data: unknown
  try {
    response = await fetch(
      `/api${path}`,
      {
        method,
        headers: {
          // Has Cloudflare Access answer 401 when a sign-in has run out, not send us to its login page.
          'X-Requested-With': 'XMLHttpRequest',
          ...(body && {
            'Content-Type': body instanceof Blob ? 'application/octet-stream' : 'application/json',
          }),
        },
        body: body instanceof Blob ? body : body && JSON.stringify(body),
      },
    )
    // Its own answers aren't JSON.
    const refused = response.status === 401 || response.status === 403
    data = await response.json().catch((err: unknown) => {
      if (!refused) throw err
    })
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.")
  }
  if (!response.ok) {
    const problem = errorBody.safeParse(data).data
    if (response.status === 401) {
      signIn.dispatchEvent(new Event('ended'))
      throw new ApiError('Your sign-in has ended. Reload the page to sign in again.')
    }
    if (response.status === 403) {
      signIn.dispatchEvent(new CustomEvent('refused', { detail: problem?.error }))
    }
    throw new ApiError(problem?.error ?? 'Something went wrong. Try again.', problem?.field, problem?.already)
  }
  return schema.parse(data)
}

export const api = {
  async everything() {
    const [locations, containers, plants, past, season, recipes, supplies, trip] = await Promise.all([
      call(z.array(locationSchema), '/locations'),
      call(z.array(containerSchema), '/containers'),
      call(z.array(plantSchema), '/plants'),
      call(z.array(plantSchema), '/plants/past'),
      call(seasonSchema.nullable(), '/season'),
      call(z.array(recipeSchema), '/soil-recipes'),
      call(z.array(supplySchema), '/supplies'),
      call(tripSchema, '/trip'),
    ])
    return { locations, containers, plants, past, season, recipes, supplies, trip }
  },
  /** Who is signed in, or null if this Potluck has no sign-in. */
  me: () => call(meSchema, '/me'),
  rename: (name: string) => call(personSchema, '/me', { name }, 'PATCH'),
  /** What Claude may do for me, or null if this Potluck isn't set up for Claude. */
  claude: () => call(claudeSchema, '/me/claude'),
  setClaude: (access: ClaudeAccess) => call(claudeSchema, '/me/claude', { access }, 'PATCH'),
  setMyPlants: (input: MyPlantsInput) => call(idOnly, '/me/plants', input, 'PATCH'),
  people: () => call(z.array(personSchema), '/people'),
  invite: (input: PersonInput) => call(personSchema, '/people', input),
  removePerson: (id: string) => call(idOnly, `/people/${id}`, undefined, 'DELETE'),
  /** My daily reminder, and which of my devices get it. */
  reminder: () => call(reminderSchema, '/reminder'),
  setReminder: (input: ReminderInput) => call(reminderSchema, '/reminder', input, 'PUT'),
  dropDevice: (endpoint: string) => call(reminderSchema, '/reminder/device', { endpoint }, 'DELETE'),
  testReminder: (endpoint: string) => call(reminderSchema, '/reminder/test', { endpoint }),
  plant: (id: string) => call(plantDetailSchema, `/plants/${id}`),
  container: (id: string) => call(containerDetailSchema, `/containers/${id}`),
  addLocation: (input: LocationInput) => call(locationSchema, '/locations', input),
  addContainer: (input: ContainerInput) => call(containerDetailSchema, '/containers', input),
  addPlant: (input: PlantInput) => call(plantDetailSchema, '/plants', input),
  /** Each is a plant of its own. */
  addCuttings: (input: CuttingsInput) => call(z.array(plantDetailSchema), '/cuttings', input),
  /** Also starts following a plant that wasn't. */
  setPropagation: (id: string, input: PropagationPatch) =>
    call(plantDetailSchema, `/plants/${id}/propagation`, input, 'PATCH'),
  removePropagation: (id: string) =>
    call(plantDetailSchema, `/plants/${id}/propagation`, undefined, 'DELETE'),
  setParents: (id: string, input: ParentsInput) => call(plantDetailSchema, `/plants/${id}/parents`, input, 'PUT'),
  potUp: (id: string, input: PotUpInput) => call(plantDetailSchema, `/plants/${id}/pot-up`, input),
  /** Says a plant is gone. It's in `past` from then on. */
  endPlant: (id: string, input: EndingInput) =>
    call(plantDetailSchema, `/plants/${id}/ending`, input, 'PUT'),
  bringPlantBack: (id: string) => call(plantDetailSchema, `/plants/${id}/ending`, undefined, 'DELETE'),
  movePlant: (id: string, input: MoveInput) =>
    call(plantDetailSchema, `/plants/${id}/moves`, input),
  editContainer: (id: string, input: ContainerPatch) =>
    call(containerDetailSchema, `/containers/${id}`, input, 'PATCH'),
  editPlant: (id: string, input: PlantPatch) =>
    call(plantDetailSchema, `/plants/${id}`, input, 'PATCH'),
  setSchedule: (id: string, input: SchedulePatch) =>
    call(plantDetailSchema, `/plants/${id}/schedule`, input, 'PATCH'),
  setPoleSchedule: (potId: string, input: PoleSchedulePatch) =>
    call(containerDetailSchema, `/containers/${potId}/pole-schedule`, input, 'PATCH'),
  /** Whether it had new growth. Null takes the answer back. */
  setGrowth: (id: string, input: GrowthInput) => call(plantDetailSchema, `/plants/${id}/growth`, input, 'PUT'),
  addProblem: (plantId: string, input: ProblemInput) => call(plantDetailSchema, `/plants/${plantId}/problems`, input),
  editProblem: (id: string, input: ProblemEdit) => call(plantDetailSchema, `/problems/${id}`, input, 'PUT'),
  removeProblem: (id: string) => call(plantDetailSchema, `/problems/${id}`, undefined, 'DELETE'),
  treat: (problemId: string, on: string) => call(plantDetailSchema, `/problems/${problemId}/treatments`, { on }),
  removeTreatment: (id: string) => call(plantDetailSchema, `/treatments/${id}`, undefined, 'DELETE'),
  endProblem: (id: string, input: ProblemEnding) => call(plantDetailSchema, `/problems/${id}/ending`, input, 'PUT'),
  reopenProblem: (id: string) => call(plantDetailSchema, `/problems/${id}/ending`, undefined, 'DELETE'),
  /** It needs another treatment. */
  stillThere: (id: string) => call(plantDetailSchema, `/problems/${id}/still-there`, {}),
  checkNearby: (id: string, input: NearbyInput) => call(plantDetailSchema, `/problems/${id}/nearby`, input),
  /** What measures each room, or null if this Potluck isn't connected to Home Assistant. */
  roomSensors: () => call(roomSensorsSchema, '/room-sensors'),
  setRoomSensors: (roomId: string, input: RoomSensorsInput) =>
    call(roomSensorsSchema, `/locations/${roomId}/sensors`, input, 'PUT'),
  /** How Potluck knows when it's winter. */
  setSeason: (input: Season) => call(seasonSchema, '/season', input, 'PUT'),
  correctStay: (id: string, stayId: string, input: MoveInput) =>
    call(plantDetailSchema, `/plants/${id}/stays/${stayId}`, input, 'PATCH'),
  removeStay: (id: string, stayId: string) =>
    call(plantDetailSchema, `/plants/${id}/stays/${stayId}`, undefined, 'DELETE'),
  /** The ids of the pots and plants watered on a day. */
  wateredOn: (day: string) => call(z.array(z.string()), `/care/watered?on=${day}`),
  logCare: (input: CareInput | PlantCareInput) => call(z.array(careEntrySchema), '/care', input),
  correctCare: (id: string, input: CarePatch) =>
    call(careEntrySchema, `/care/${id}`, input, 'PATCH'),
  removeCare: (id: string) => call(idOnly, `/care/${id}`, undefined, 'DELETE'),
  /** Puts off one job. Gives back an id for bringing it back. */
  postpone: (input: PostponeInput) => call(idOnly, '/postponements', input),
  bringBack: (id: string) => call(idOnly, `/postponements/${id}`, undefined, 'DELETE'),
  checkSoil: (potId: string, input: SoilCheckInput) =>
    call(soilCheckSchema, `/containers/${potId}/soil-checks`, input),
  /** Takes back one that found it damp. */
  removeSoilCheck: (id: string) => call(idOnly, `/soil-checks/${id}`, undefined, 'DELETE'),
  /** Which mix suits a pot. Null when nothing in it has a guide that says. */
  soilSuggestion: (potId: string) => call(soilSuggestionSchema, `/containers/${potId}/soil-suggestion`),
  /** Logs fresh soil, and saves what it is now. */
  changeSoil: (potId: string, input: FreshSoilInput) =>
    call(containerDetailSchema, `/containers/${potId}/fresh-soil`, input),
  addRecipe: (input: RecipeInput) => call(recipeSchema, '/soil-recipes', input),
  editRecipe: (id: string, input: RecipeInput) => call(recipeSchema, `/soil-recipes/${id}`, input, 'PUT'),
  removeRecipe: (id: string) => call(idOnly, `/soil-recipes/${id}`, undefined, 'DELETE'),
  addSupply: (input: SupplyInput) => call(supplySchema, '/supplies', input),
  editSupply: (id: string, input: SupplyPatch) => call(supplySchema, `/supplies/${id}`, input, 'PATCH'),
  removeSupply: (id: string) => call(idOnly, `/supplies/${id}`, undefined, 'DELETE'),
  /** Plans a trip, or moves the one that's planned. */
  setTrip: (input: TripInput) => call(tripSchema, '/trip', input, 'PUT'),
  /** Makes the plant sitter's link, or changes its notes. */
  setSitter: (id: string, input: SitterInput) => call(tripSchema, `/trips/${id}/sitter`, input, 'PUT'),
  removeSitter: (id: string) => call(tripSchema, `/trips/${id}/sitter`, undefined, 'DELETE'),
  removeTrip: (id: string) => call(idOnly, `/trips/${id}`, undefined, 'DELETE'),
  /** Forgets what a pot's soil checks taught. */
  startOver: (potId: string) => call(idOnly, `/containers/${potId}/soil-checks`, undefined, 'DELETE'),
  /** `on` is today, for a photo that doesn't say when it was taken. */
  addPhoto: (plantId: string, file: File, on: string) =>
    call(photoSchema, `/plants/${plantId}/photos?on=${on}`, file),
  correctPhoto: (id: string, on: string) => call(photoSchema, `/photos/${id}`, { on }, 'PATCH'),
  removePhoto: (id: string) => call(idOnly, `/photos/${id}`, undefined, 'DELETE'),
  removeContainer: (id: string) => call(idOnly, `/containers/${id}`, undefined, 'DELETE'),
  removePlant: (id: string) => call(idOnly, `/plants/${id}`, undefined, 'DELETE'),
}

export type Everything = Awaited<ReturnType<typeof api.everything>>
