import type { Container, Due, Plant, Trip } from '@potluck/shared'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { today } from './words'

const inDays = (days: number) =>
  new Date(Date.parse(today()) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
const room = { id: 'k', name: 'Kitchen', environment: 'INDOOR' as const }
const nothing = { WATER: null, FERTILIZE: null, CHANGE_WATER: null }
const none: Due = { on: null, why: 'NO_NUMBER' }
const dated: Due = {
  on: inDays(2),
  last: inDays(-5),
  numbers: { days: 7, winterDays: null, pausesInWinter: false },
  season: 'ALL_YEAR',
  paused: false,
  winterNow: false,
  usual: null,
  plantId: null,
  uncounted: [],
  postponed: null,
}
const makePot = (id: string, name: string, water: Due = dated): Container => ({
  id, name, type: 'POT', material: null, diameterMm: null, heightMm: null, hasDrainage: null, soil: null,
  soilMix: null, recipe: null, light: null, pole: null, location: room, plants: [], lastWatering: null,
  next: { water, fertilizer: none, pole: null },
})
const inPot = (pot: Container): Plant => ({
  id: `in-${pot.id}`, nickname: `Plant ${pot.id}`, species: null,
  placement: {
    id: `s-${pot.id}`, kind: 'CONTAINER', container: pot, location: null, startedOn: '2026-01-01', endedOn: null,
    withClaude: false,
  },
  lastWatering: null, guide: null, photo: null, photoMonths: null, owner: null, schedule: nothing,
  follows: nothing, fit: null, growth: null, problems: [], propagation: null, parents: [], ended: null,
  next: pot.next,
})

let trip: Trip | null
let sent: { method: string; path: string; body: unknown }[]
const planned = (startsOn: string): Trip => ({
  id: 't',
  startsOn,
  endsOn: inDays(20),
  sitter: null,
  sitterReady: false,
  waterings: [
    { id: 'a', before: 'DUE', away: [] },
    { id: 'b', before: 'EARLY', away: [inDays(8)] },
    { id: 'c', before: null, away: [inDays(3), inDays(7), inDays(11), inDays(15)] },
  ],
})

beforeEach(() => {
  localStorage.clear()
  window.location.hash = '#today'
  sent = []
  const pots = [makePot('a', 'Fern'), makePot('b', 'Ivy'), makePot('c', 'Mint'), makePot('d', 'Cactus'), makePot('e', 'Mystery', none)]
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, { method, body }: RequestInit) => {
      if (method !== 'GET') {
        sent.push({ method: method!, path, body: body && JSON.parse(String(body)) })
        if (path === '/api/care') {
          trip = { ...trip!, waterings: trip!.waterings.slice(2) }
          return Response.json([])
        }
        trip = method === 'DELETE' ? null : planned(inDays(1))
        return Response.json(method === 'DELETE' ? { id: 't' } : trip)
      }
      const lists: Record<string, unknown> = {
        '/api/locations': [room],
        '/api/containers': pots,
        '/api/plants': pots.map(inPot),
        '/api/season': null,
        '/api/trip': trip,
        '/api/me': null,
      }
      return Response.json(path in lists ? lists[path] : [])
    }),
  )
})

const section = (name: string) => screen.getByRole('heading', { name: new RegExp(`^${name}`) }).closest('section')!

it('plans a trip from Settings, and cancels it', async () => {
  trip = null
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('button', { name: /Going away.*Nothing planned/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Plan a trip' }))
  fireEvent.change(screen.getByLabelText('Day you leave'), { target: { value: inDays(1) } })
  fireEvent.change(screen.getByLabelText("Day you're back"), { target: { value: inDays(20) } })
  fireEvent.click(screen.getByRole('button', { name: 'Plan it' }))
  expect(await screen.findByRole('heading', { name: /^Away / })).toBeVisible()
  expect(sent).toEqual([{ method: 'PUT', path: '/api/trip', body: { startsOn: inDays(1), endsOn: inDays(20) } }])

  const before = section('Water before you leave')
  expect(within(before).getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
    expect.stringMatching(/Fern.*Due by then/),
    expect.stringMatching(/Ivy.*A little early/),
  ])
  const away = section("Needs water while you're away")
  expect(within(away).getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
    expect.stringMatching(/Ivy.*Around/),
    expect.stringMatching(/Mint.*4 times, about every 4 days from/),
  ])
  expect(screen.getByText(/1 more doesn't need water until you're back/)).toBeVisible()
  expect(screen.getByRole('heading', { name: /Potluck can't tell.*1/ })).toBeVisible()

  fireEvent.click(screen.getByRole('button', { name: 'Cancel this trip' }))
  fireEvent.click(screen.getByRole('button', { name: 'Cancel trip' }))
  expect(await screen.findByRole('button', { name: 'Plan a trip' })).toBeVisible()
})

it('asks on Today just before leaving, and logs the last round', async () => {
  trip = planned(inDays(1))
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: /Before you leave.*2 to water/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Log watering' }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ivy' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save 1 watered' }))
  expect(await screen.findByText('1 watered.')).toBeVisible()
  expect(sent[0]).toMatchObject({
    path: '/api/care',
    body: { to: [{ kind: 'CONTAINER', containerId: 'a' }], kinds: ['WATER'], on: today() },
  })
  expect(screen.getByText("Nothing. It's all fine until you go.")).toBeVisible()
})

it('stays off Today until the trip is close, and says nothing about leaving once they left', async () => {
  trip = planned(inDays(9))
  const { unmount } = render(<App />)
  expect(await screen.findByRole('button', { name: /Fern/ })).toBeVisible()
  expect(screen.queryByRole('button', { name: /Before you leave/ })).toBeNull()
  unmount()

  trip = { ...planned(inDays(-1)), waterings: [{ id: 'c', before: null, away: [inDays(3)] }] }
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('button', { name: /Going away/ }))
  expect(screen.queryByRole('heading', { name: /Water before you leave/ })).toBeNull()
  expect(section("Needs water while you're away")).toHaveTextContent('Mint')
})

it("makes a sitter's link, and turns it off", async () => {
  trip = { ...planned(inDays(1)), sitterReady: true }
  const link = 'https://sitter.example.com/sit#secret'
  vi.mocked(fetch).mockImplementation(((plain) => async (path, init) => {
    if (!String(path).endsWith('/sitter')) return plain(path, init)
    sent.push({ method: init!.method!, path: String(path), body: init?.body && JSON.parse(String(init.body)) })
    const notes = init?.body ? (JSON.parse(String(init.body)) as { notes: string }).notes : null
    trip = { ...trip!, sitter: init?.method === 'PUT' ? { link, notes } : null }
    return Response.json(trip)
  })(vi.mocked(fetch).getMockImplementation()!))
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: /Before you leave/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Make a sitter link' }))
  fireEvent.change(screen.getByLabelText(/^Notes/), { target: { value: 'Under the sink' } })
  fireEvent.click(screen.getByRole('button', { name: 'Make link' }))
  expect(await screen.findByRole('link', { name: link })).toBeVisible()
  expect(sent[0]).toEqual({ method: 'PUT', path: '/api/trips/t/sitter', body: { notes: 'Under the sink' } })

  fireEvent.click(screen.getByRole('button', { name: 'Turn off link' }))
  fireEvent.click(screen.getByRole('button', { name: 'Turn off link' }))
  expect(await screen.findByRole('button', { name: 'Make a sitter link' })).toBeVisible()
})
