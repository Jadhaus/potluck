import {
  containerDetailSchema,
  containerSchema,
  locationSchema,
  plantDetailSchema,
  plantSchema,
  type ContainerInput,
  type LocationInput,
  type MoveInput,
  type PlantInput,
} from '@potluck/shared'
import { z } from 'zod'

/** An error whose message can be shown as it is. */
export class ApiError extends Error {
  constructor(
    message: string,
    /** The input it's about, if it's about one. */
    readonly field?: string,
  ) {
    super(message)
  }
}

const errorBody = z.object({ error: z.string(), field: z.string().optional() })

async function call<T>(schema: z.ZodType<T>, path: string, body?: object): Promise<T> {
  let response: Response
  let data: unknown
  try {
    response = await fetch(
      `/api${path}`,
      body && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    )
    data = await response.json()
  } catch {
    throw new ApiError("Can't reach the server. Check your connection and try again.")
  }
  if (!response.ok) {
    const problem = errorBody.safeParse(data).data
    throw new ApiError(problem?.error ?? 'Something went wrong. Try again.', problem?.field)
  }
  return schema.parse(data)
}

export const api = {
  async everything() {
    const [locations, containers, plants] = await Promise.all([
      call(z.array(locationSchema), '/locations'),
      call(z.array(containerSchema), '/containers'),
      call(z.array(plantSchema), '/plants'),
    ])
    return { locations, containers, plants }
  },
  plant: (id: string) => call(plantDetailSchema, `/plants/${id}`),
  container: (id: string) => call(containerDetailSchema, `/containers/${id}`),
  addLocation: (input: LocationInput) => call(locationSchema, '/locations', input),
  addContainer: (input: ContainerInput) => call(containerDetailSchema, '/containers', input),
  addPlant: (input: PlantInput) => call(plantDetailSchema, '/plants', input),
  movePlant: (id: string, input: MoveInput) =>
    call(plantDetailSchema, `/plants/${id}/moves`, input),
}

export type Everything = Awaited<ReturnType<typeof api.everything>>
