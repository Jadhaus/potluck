import type { ReadingKind } from '@potluck/shared'
import { z } from 'zod'

const timeoutMs = 10_000

/** Asks Home Assistant for something, as the user made only for Potluck. */
export type Ask = (path: string, body?: object) => Promise<unknown>

export function homeAssistant({ url, token }: { url: string; token: string }, fetcher: typeof fetch = fetch): Ask {
  return async (path, body) => {
    const res = await fetcher(`${url}/api/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }),
      // Following one could hand the token to another address.
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (res.status === 401) throw new Error('Home Assistant refused the token')
    if (!res.ok) throw new Error(`Home Assistant answered ${res.status} to ${path.split('?')[0]}`)
    return res.json()
  }
}

/** One item on a to-do list in Home Assistant. */
export interface TodoItem {
  id: string
  title: string
  notes: string
  done: boolean
}

/** What Potluck does with its list. Tests replace it. */
export interface TodoList {
  read: () => Promise<TodoItem[]>
  add: (item: Pick<TodoItem, 'title' | 'notes'>) => Promise<void>
  change: (id: string, changes: Partial<Omit<TodoItem, 'id'>>) => Promise<void>
  remove: (ids: string[]) => Promise<void>
}

const listAnswer = z.object({
  service_response: z.record(
    z.string(),
    z.object({
      items: z.array(
        z.object({
          uid: z.string(),
          summary: z.string(),
          description: z.string().default(''),
          status: z.enum(['needs_action', 'completed']),
        }),
      ),
    }),
  ),
})

/** Uses Home Assistant's own to-do actions, so any list it can add to, change and clear works. */
export function todoList(ask: Ask, list: string): TodoList {
  const act = async (action: string, data: object) => {
    await ask(`services/todo/${action}`, { entity_id: list, ...data })
  }
  return {
    async read() {
      const statuses = { entity_id: list, status: ['needs_action', 'completed'] }
      const answer = listAnswer.parse(await ask('services/todo/get_items?return_response', statuses))
      // Left out when the list is gone or not ready yet, which isn't the same as empty.
      const found = answer.service_response[list]
      if (!found) throw new Error(`Home Assistant has no list called ${list}, or it isn't ready`)
      return found.items.map(({ uid, summary, description, status }) => ({
        id: uid,
        title: summary,
        notes: description,
        done: status === 'completed',
      }))
    },
    add: ({ title, notes }) => act('add_item', { item: title, description: notes }),
    change: (id, { title, notes, done }) =>
      act('update_item', {
        item: id,
        ...(title !== undefined && { rename: title }),
        ...(notes !== undefined && { description: notes }),
        ...(done !== undefined && { status: done ? 'completed' : 'needs_action' }),
      }),
    remove: (ids) => act('remove_item', { item: ids }),
  }
}

/** A sensor that measures temperature or humidity, in °C or percent. */
export interface Sensor {
  id: string
  name: string
  kind: ReadingKind
  /** Null when it isn't working. */
  now: number | null
  readAt: Date
  /** Turns what it says into °C or percent, or null when that makes no sense. */
  read: (state: string) => number | null
}
export interface Change {
  state: string
  at: Date
}

/** What Potluck reads. Tests replace it. */
export interface Sensors {
  all: () => Promise<Sensor[]>
  /** What each said since then, oldest first, by its id. */
  since: (ids: string[], from: Date) => Promise<Map<string, Change[]>>
}

const stateList = z.array(
  z.object({
    entity_id: z.string(),
    state: z.string(),
    last_updated: z.coerce.date(),
    /** Also moves when it says the same thing again. */
    last_reported: z.coerce.date().optional(),
    attributes: z.object({
      device_class: z.string().nullish(),
      unit_of_measurement: z.string().nullish(),
      friendly_name: z.string().nullish(),
    }),
  }),
)
const history = z.array(
  z.array(z.object({ entity_id: z.string().optional(), state: z.string(), last_changed: z.coerce.date() })),
)

const readers: Record<string, { kind: ReadingKind; read: (value: number) => number | null }> = {
  'temperature °C': { kind: 'TEMPERATURE', read: (c) => (c > -30 && c < 60 ? c : null) },
  'temperature °F': { kind: 'TEMPERATURE', read: (f) => (f > -22 && f < 140 ? ((f - 32) * 5) / 9 : null) },
  'humidity %': { kind: 'HUMIDITY', read: (percent) => (percent > 0 && percent <= 100 ? percent : null) },
}

export function sensors(ask: Ask): Sensors {
  return {
    async all() {
      return stateList.parse(await ask('states')).flatMap((one): Sensor[] => {
        const { device_class, unit_of_measurement, friendly_name } = one.attributes
        const reader = readers[`${device_class} ${unit_of_measurement}`]
        if (!reader || !one.entity_id.startsWith('sensor.')) return []
        // "unavailable" and "unknown" aren't numbers, and neither is an empty state.
        const read = (state: string) => {
          const value = state.trim() === '' ? NaN : Number(state)
          return Number.isFinite(value) ? reader.read(value) : null
        }
        return [
          {
            id: one.entity_id,
            name: friendly_name || one.entity_id,
            kind: reader.kind,
            now: read(one.state),
            readAt: one.last_reported ?? one.last_updated,
            read,
          },
        ]
      })
    },
    async since(ids, from) {
      const query = new URLSearchParams({ filter_entity_id: ids.join(','), end_time: new Date().toISOString() })
      const path = `history/period/${encodeURIComponent(from.toISOString())}?${query}&minimal_response&no_attributes`
      return new Map(
        history.parse(await ask(path)).flatMap((changes): [string, Change[]][] => {
          // Only the first of each says which one it is.
          const id = changes[0]?.entity_id
          return id ? [[id, changes.map(({ state, last_changed }) => ({ state, at: last_changed }))]] : []
        }),
      )
    },
  }
}
