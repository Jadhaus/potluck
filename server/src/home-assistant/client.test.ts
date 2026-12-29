import { expect, it, vi } from 'vitest'
import { todoList } from './client.js'

const settings = { url: 'http://ha.example:8123', token: 'secret', list: 'todo.potluck' }
const answering = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(body, { status }))

it('reads the list with its token, and never follows a redirect', async () => {
  const items = [
    { uid: 'a', summary: 'Water Fern', status: 'needs_action', description: 'Kitchen.' },
    { uid: 'b', summary: 'Milk', status: 'completed' },
  ]
  const fetcher = answering({ changed_states: [], service_response: { 'todo.potluck': { items } } })
  expect(await todoList(settings, fetcher).read()).toEqual([
    { id: 'a', title: 'Water Fern', notes: 'Kitchen.', done: false },
    { id: 'b', title: 'Milk', notes: '', done: true },
  ])
  const [address, options] = fetcher.mock.calls[0]!
  expect(address).toBe('http://ha.example:8123/api/services/todo/get_items?return_response')
  expect(options).toMatchObject({ headers: { Authorization: 'Bearer secret' }, redirect: 'error' })
})

it('tells a missing list from an empty one', async () => {
  await expect(todoList(settings, answering({ service_response: {} })).read()).rejects.toThrow('todo.potluck')
})

it('never repeats the token when it is refused', async () => {
  await expect(todoList(settings, answering({}, 401)).read()).rejects.toThrow(/^(?!.*secret).*refused the token/)
})
