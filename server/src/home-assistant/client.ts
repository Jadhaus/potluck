import { z } from 'zod'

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

export interface HomeAssistant {
  url: string
  /** Of a user made only for Potluck. */
  token: string
  /** The list's entity id, such as todo.potluck. */
  list: string
}

const answer = z.object({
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

const timeoutMs = 10_000
const statusOf = (done: boolean) => (done ? 'completed' : 'needs_action')

/** Uses Home Assistant's own to-do actions, so any list it can add to, change and clear works. */
export function todoList({ url, token, list }: HomeAssistant, fetcher: typeof fetch = fetch): TodoList {
  async function call(action: string, data: object, withAnswer = false): Promise<unknown> {
    const address = `${url}/api/services/todo/${action}${withAnswer ? '?return_response' : ''}`
    const res = await fetcher(address, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ entity_id: list, ...data }),
      // Following one could hand the token to another address.
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (res.status === 401) throw new Error('Home Assistant refused the token')
    if (!res.ok) throw new Error(`Home Assistant answered ${res.status} to todo.${action} on ${list}`)
    return withAnswer ? res.json() : undefined
  }

  return {
    async read() {
      const { service_response: lists } = answer.parse(
        await call('get_items', { status: ['needs_action', 'completed'] }, true),
      )
      // Left out when the list is gone or not ready yet, which isn't the same as empty.
      const found = lists[list]
      if (!found) throw new Error(`Home Assistant has no list called ${list}, or it isn't ready`)
      return found.items.map(({ uid, summary, description, status }) => ({
        id: uid,
        title: summary,
        notes: description,
        done: status === 'completed',
      }))
    },
    async add({ title, notes }) {
      await call('add_item', { item: title, description: notes })
    },
    async change(id, { title, notes, done }) {
      await call('update_item', {
        item: id,
        ...(title !== undefined && { rename: title }),
        ...(notes !== undefined && { description: notes }),
        ...(done !== undefined && { status: statusOf(done) }),
      })
    },
    async remove(ids) {
      if (ids.length > 0) await call('remove_item', { item: ids })
    },
  }
}
