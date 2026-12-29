import type { Air, Location, Plant, RoomSensors } from '@potluck/shared'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { RoomAir } from './rooms'

const room = (id: string, name: string, air?: Air): Location => ({ id, name, environment: 'INDOOR', ...(air && { air }) })
const said = (now: number, level: 'LOW' | 'HIGH' | null = null) => ({ now, average: now, low: now, level })
let sensors: RoomSensors
let sent: unknown[]

beforeEach(() => {
  window.location.hash = '#today'
  sent = []
  sensors = {
    sensors: [
      { id: 'sensor.a', name: 'Attic temperature', kind: 'TEMPERATURE', now: 15 },
      { id: 'sensor.k', name: 'Kitchen temperature', kind: 'TEMPERATURE', now: 20 },
      { id: 'sensor.h', name: 'Kitchen humidity', kind: 'HUMIDITY', now: null },
    ],
    links: [],
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, { method, body }: RequestInit) => {
      if (method === 'PUT') {
        sent.push([path, JSON.parse(String(body))])
        sensors = { ...sensors!, links: [{ locationId: 'k', kind: 'TEMPERATURE', sensorId: 'sensor.k', working: true }] }
      }
      const kitchen = room('k', 'Kitchen', sensors?.links.length ? { temperature: said(20), humidity: null } : undefined)
      const answers: Record<string, unknown> = {
        '/api/locations': [kitchen, room('d', 'Den')],
        '/api/season': null,
        '/api/trip': null,
        '/api/me': null,
        '/api/room-sensors': sensors,
        '/api/locations/k/sensors': sensors,
      }
      return Response.json(path in answers ? answers[path] : [])
    }),
  )
})

async function open() {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('button', { name: /^Room sensors/ }))
}

it('links a room to its sensor, with the likely ones first', async () => {
  await open()
  fireEvent.click(screen.getByRole('button', { name: 'Kitchen Not set' }))
  const field = screen.getByLabelText(/^Temperature/)
  expect([...field.children].map((option) => option.textContent)).toEqual([
    'None', 'Kitchen temperature: 68\u00a0°F (20\u00a0°C)', 'Attic temperature: 59\u00a0°F (15\u00a0°C)',
  ])
  expect(screen.getByRole('option', { name: 'Kitchen humidity: not working' })).toBeTruthy()
  fireEvent.change(field, { target: { value: 'sensor.k' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
  expect(await screen.findByRole('button', { name: /^Kitchen 68/ })).toBeTruthy()
  expect(sent).toEqual([['/api/locations/k/sensors', { temperature: 'sensor.k', humidity: null }]])
  fireEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(await screen.findByRole('button', { name: 'Room sensors 1 of 2 rooms' })).toBeTruthy()
})

it('says when Home Assistant cannot be reached, and tries again', async () => {
  const before = sensors!
  sensors = { ...before, sensors: null }
  await open()
  expect(screen.getByRole('alert').textContent).toContain("Can't reach Home Assistant")
  sensors = before
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('button', { name: 'Kitchen Not set' })).toBeTruthy()
})

it("shows what a plant won't like about its room without opening anything", () => {
  const plant = (guide: Plant['guide']) =>
    ({ guide, placement: { location: room('k', 'Kitchen', { temperature: said(8), humidity: said(30, 'LOW') }) } }) as Plant
  const { container, rerender } = render(<RoomAir plant={plant('boston-fern')} />)
  expect(container.querySelector('summary')!.textContent).toMatch(/Colder than it likes.*Drier than it likes/)
  rerender(<RoomAir plant={plant(null)} />)
  expect(container.querySelector('summary')!.textContent).not.toMatch(/likes/)
})
