import { expect, it, vi } from 'vitest'
import { homeAssistant, sensors, todoList } from './client.js'

const settings = { url: 'http://ha.example:8123', token: 'secret' }
const listOf = (fetcher: typeof fetch) => todoList(homeAssistant(settings, fetcher), 'todo.potluck')
const answering = (body: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(body, { status }))

it('reads the list with its token, and never follows a redirect', async () => {
  const items = [
    { uid: 'a', summary: 'Water Fern', status: 'needs_action', description: 'Kitchen.' },
    { uid: 'b', summary: 'Milk', status: 'completed' },
  ]
  const fetcher = answering({ changed_states: [], service_response: { 'todo.potluck': { items } } })
  expect(await listOf(fetcher).read()).toEqual([
    { id: 'a', title: 'Water Fern', notes: 'Kitchen.', done: false },
    { id: 'b', title: 'Milk', notes: '', done: true },
  ])
  const [address, options] = fetcher.mock.calls[0]!
  expect(address).toBe('http://ha.example:8123/api/services/todo/get_items?return_response')
  expect(options).toMatchObject({ headers: { Authorization: 'Bearer secret' }, redirect: 'error' })
})

it('tells a missing list from an empty one', async () => {
  await expect(listOf(answering({ service_response: {} })).read()).rejects.toThrow('todo.potluck')
})

it('never repeats the token when it is refused', async () => {
  await expect(listOf(answering({}, 401)).read()).rejects.toThrow(/^(?!.*secret).*refused the token/)
})

it('reads only temperature and humidity, in °C and percent', async () => {
  const at = '2026-01-02T03:04:05+00:00'
  const state = (entity_id: string, state: string, device_class?: string, unit_of_measurement?: string) => ({
    entity_id, state, last_updated: at, last_reported: at, attributes: { device_class, unit_of_measurement, friendly_name: entity_id.toUpperCase() },
  })
  const found = await sensors(
    homeAssistant(settings, answering([
      state('sensor.a', '20.5', 'temperature', '°C'),
      state('sensor.b', '68', 'temperature', '°F'),
      state('sensor.c', 'unavailable', 'humidity', '%'),
      state('sensor.d', '0', 'humidity', '%'),
      state('sensor.e', '50', 'battery', '%'),
      state('light.f', 'on'),
    ])),
  ).all()
  expect(found.map(({ id, kind, now }) => [id, kind, now])).toEqual([
    ['sensor.a', 'TEMPERATURE', 20.5],
    ['sensor.b', 'TEMPERATURE', 20],
    ['sensor.c', 'HUMIDITY', null],
    ['sensor.d', 'HUMIDITY', null],
  ])
})
