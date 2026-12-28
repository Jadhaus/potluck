import type { Container, Due, Plant, Pole } from '@potluck/shared'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { today } from './words'

const inDays = (days: number) => {
  const date = new Date(`${today()}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
const due = (days: number): Due => ({
  on: inDays(days),
  last: inDays(days - 3),
  postponed: null,
  plantId: null,
  uncounted: [],
  usual: null,
  numbers: { days: 3, winterDays: null, pausesInWinter: false },
  season: 'ALL_YEAR',
  paused: false,
  winterNow: false,
})
const never: Due = { on: null, why: 'NEVER_DONE' }
const pole: Pole = {
  material: 'MOSS',
  heightMm: 610,
  addedOn: null,
  days: { WET_POLE: 3, TIE_IN: 30, EXTEND_POLE: 90 },
  own: [],
}
const summary = { id: 'a', name: 'Blue', type: 'POT', material: null, diameterMm: 200, location: null } as const

let pot: Container
let plant: Plant
let sent: { method?: string; path: string; body: unknown }[]

/** One pot with one plant and a pole. */
function show(wet: Due, tie: Due, extend: Due) {
  const next = {
    water: { on: null, why: 'NOT_WANTED' as const },
    fertilizer: { on: null, why: 'NOT_WANTED' as const },
    pole: { WET_POLE: wet, TIE_IN: tie, EXTEND_POLE: extend },
  }
  const monty = { id: 'p', nickname: 'Monty', species: null }
  pot = { ...summary, heightMm: null, hasDrainage: null, soil: null, soilMix: null, recipe: null, light: null, pole, plants: [monty], lastWatering: null, next }
  plant = {
    ...monty,
    placement: { id: 's', kind: 'CONTAINER', container: summary, location: null, startedOn: '2026-01-01', endedOn: null, withClaude: false },
    lastWatering: null,
    guide: null,
    photo: null,
    photoMonths: null,
    owner: null,
    schedule: { WATER: null, FERTILIZE: null, CHANGE_WATER: null },
    follows: { WATER: 'OFF', FERTILIZE: 'OFF', CHANGE_WATER: null },
    fit: null,
    growth: null,
    problems: [],
    propagation: null,
    parents: [],
    ended: null,
    next,
  }
  render(<App />)
}
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const pick = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => {
  localStorage.clear()
  window.location.hash = ''
  sent = []
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      const detail = { ...pot, history: [], care: [] }
      if (init && init.method !== 'GET') {
        sent.push({ method: init.method, path, body: init.body && JSON.parse(String(init.body)) })
        const entry = { id: 'e', kind: 'WET_POLE', container: null, on: today(), amountMl: null, customName: null, notes: null, loggedAt: new Date().toISOString(), by: null, withClaude: false }
        return Response.json(path === '/api/care' ? [entry] : detail)
      }
      const all: Record<string, unknown> = {
        '/api/locations': [],
        '/api/containers': [pot],
        '/api/plants': [plant],
        '/api/plants/past': [],
        '/api/season': null,
        '/api/soil-recipes': [],
        '/api/supplies': [],
        '/api/trip': null,
        '/api/containers/a': detail,
      }
      return Response.json(all[path] ?? null)
    }),
  )
})

it("lists a pole's jobs on Today, and logs each as its own", async () => {
  show(due(-1), due(0), due(5))
  const tick = await screen.findByRole('button', { name: 'Blue: moss pole wetted' })
  expect(screen.getByText('2 to do')).toBeInTheDocument()
  expect(tick.closest('li')).toHaveTextContent('Wet the pole if it feels dryTie in new growth')
  fireEvent.click(tick)
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Blue: moss pole wetted.'))
  expect(sent).toEqual([
    {
      method: 'POST',
      path: '/api/care',
      body: { to: [{ kind: 'CONTAINER', containerId: 'a' }], kinds: ['WET_POLE'], on: today() },
    },
  ])
})

it("says why, and puts off only that job", async () => {
  show(due(-1), due(20), due(40))
  fireEvent.click(await screen.findByRole('button', { name: 'Blue' }))
  expect(screen.getByText(/^3 days after .*: Potluck's estimate for moss poles\.$/)).toBeInTheDocument()
  click('Tomorrow')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toMatchObject({ path: '/api/postponements', body: { job: 'WET_POLE' } })
})

it("shows what the pole needs next in the pot's details, and saves its schedule", async () => {
  window.location.hash = '#plants'
  show(due(2), due(20), due(40))
  fireEvent.click(await screen.findByRole('button', { name: 'Blue' }))
  const row = screen.getByRole('heading', { name: 'Moss pole Wet the pole in about 2 days' }).closest('details')!
  expect(row).not.toHaveAttribute('open')
  expect(row).toHaveTextContent('Sphagnum moss · 24 inches tall')
  fireEvent.click(within(row).getByText('Change pole schedule'))
  pick('Wetting dates', 'OWN')
  pick('Days between wettings', '5')
  pick('Extending dates', 'OFF')
  click('Save schedule')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toEqual({
    method: 'PATCH',
    path: '/api/containers/a/pole-schedule',
    body: { WET_POLE: 5, TIE_IN: null, EXTEND_POLE: 'OFF' },
  })
})

it('opens the row by itself while there are no dates, and leads to logging its jobs', async () => {
  window.location.hash = '#plants'
  show(never, never, never)
  fireEvent.click(await screen.findByRole('button', { name: 'Blue' }))
  expect(screen.getByRole('heading', { name: 'Moss pole No dates yet' }).closest('details')).toHaveAttribute('open')
  click('Log pole care')
  expect(screen.getByLabelText('Wetted the moss pole')).toBeInTheDocument()
})

it('edits the pole in the unit the pot uses, and says what removing it does', async () => {
  window.location.hash = '#plants'
  show(due(2), due(20), due(40))
  fireEvent.click(await screen.findByRole('button', { name: 'Blue' }))
  click('Edit')
  expect(screen.getByLabelText(/^Pole height, in inches/)).toHaveValue(24)
  pick('Unit', 'cm')
  expect(screen.getByLabelText(/^Pole height, in cm/)).toHaveValue(61)
  pick(/^What the pole is covered in/, 'COIR')
  click('Save changes')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]?.body).toMatchObject({ pole: { material: 'COIR', heightMm: 610, addedOn: null } })

  fireEvent.click(await screen.findByRole('button', { name: 'Blue' }))
  click('Edit')
  fireEvent.click(screen.getByLabelText('Has a moss pole'))
  expect(screen.getByText(/Saving removes the pole and its dates/)).toBeInTheDocument()
  click('Save changes')
  await waitFor(() => expect(sent).toHaveLength(2))
  expect(sent[1]?.body).toMatchObject({ pole: null })
})
