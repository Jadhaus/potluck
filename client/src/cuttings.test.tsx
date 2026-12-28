import type { ContainerDetail, LossCause, Plant, Propagation } from '@potluck/shared'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { today } from './words'

const ago = (days: number) => {
  const date = new Date(`${today()}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() - days)
  return date.toISOString().slice(0, 10)
}
const kitchen = { id: 'k', name: 'Kitchen', environment: 'INDOOR' } as const
const started: Propagation = {
  method: 'STEM_CUTTING',
  medium: 'WATER',
  startedOn: ago(12),
  rootedOn: null,
  readyOn: null,
  pottedOn: null,
}
const inWater = (id: string, nickname: string, more: Partial<Plant> = {}): Plant => ({
  id,
  nickname,
  species: null,
  placement: { id: `s${id}`, kind: 'WATER', container: null, location: kitchen, startedOn: ago(12), endedOn: null, withClaude: false },
  lastWatering: null,
  guide: null,
  photo: null,
  photoMonths: null,
  owner: null,
  schedule: { WATER: null, FERTILIZE: null, CHANGE_WATER: null },
  follows: { WATER: null, FERTILIZE: null, CHANGE_WATER: 'MEDIUM' },
  fit: null,
  growth: null,
  problems: [],
  propagation: null,
  parents: [],
  ended: null,
  next: { water: { on: null, why: 'NEVER_DONE' }, fertilizer: null, pole: null },
  ...more,
})
const outside = inWater('o', 'Maple')
const planted: Plant = { ...outside, placement: { ...outside.placement!, kind: 'GROUND' } }
const newPot: ContainerDetail = {
  id: 'pot',
  name: null,
  type: 'POT',
  material: null,
  diameterMm: null,
  heightMm: null,
  hasDrainage: null,
  soil: null,
  soilMix: null,
  recipe: null,
  light: null,
  pole: null,
  location: kitchen,
  plants: [],
  lastWatering: null,
  next: null,
  history: [],
  care: [],
}
const goldie = { id: 'g', nickname: 'Goldie', species: null }

let plants: Plant[]
let past: Plant[]
let sent: { method?: string; path: string; body: unknown }[]

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const pick = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => {
  localStorage.clear()
  window.location.hash = '#propagation'
  plants = []
  past = []
  sent = []
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      const detail = (id: string) => {
        const plant = [...plants, ...past].find((one) => one.id === id)
        return plant ? { ...plant, history: [], care: [], photos: [] } : null
      }
      if (init && init.method !== 'GET') {
        const body = init.body ? JSON.parse(String(init.body)) : undefined
        sent.push({ method: init.method, path, body })
        const id = path.split('/')[3] ?? ''
        if (path === '/api/cuttings') {
          const added = inWater('new', 'Goldie cutting', { propagation: started, parents: [goldie] })
          plants = [...plants, added]
          return Response.json([{ ...added, history: [], care: [], photos: [] }])
        }
        if (path.endsWith('/propagation')) {
          plants = plants.map((plant) =>
            plant.id === id ? { ...plant, propagation: { ...(plant.propagation ?? started), ...body } } : plant,
          )
        }
        if (path === '/api/containers') return Response.json(newPot)
        return Response.json(detail(id))
      }
      const all: Record<string, unknown> = {
        '/api/locations': [kitchen],
        '/api/containers': [],
        '/api/plants': plants,
        '/api/plants/past': past,
        '/api/season': null,
        '/api/soil-recipes': [],
        '/api/supplies': [],
        '/api/trip': null,
      }
      return Response.json(path in all ? all[path] : detail(path.split('/')[3] ?? ''))
    }),
  )
})

it('starts empty, with a way to add the first cutting', async () => {
  plants = [planted]
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'No cuttings yet' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Add a cutting' })).toBeInTheDocument()
})

it('groups cuttings by stage, nearest to potting up first', async () => {
  plants = [
    inWater('a', 'New one', { propagation: started }),
    inWater('b', 'Rooted one', { propagation: { ...started, rootedOn: ago(2) } }),
    inWater('c', 'Ready one', { propagation: { ...started, rootedOn: ago(5), readyOn: ago(1) } }),
    inWater('d', 'Bamboo'),
  ]
  past = [
    inWater('e', 'Mushy one', {
      placement: null,
      propagation: started,
      ended: { on: ago(1), how: 'DIED', cause: null, notes: null },
    }),
  ]
  render(<App />)
  await screen.findByRole('heading', { name: 'Ready to pot up' })
  expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent).slice(0, 4)).toEqual([
    'Ready to pot up',
    'Roots showing',
    'No roots yet',
    'Also in water',
  ])
  expect(screen.getByRole('button', { name: 'New one' }).closest('li')).toHaveTextContent('In water for 12 days')
  expect(screen.getByRole('button', { name: /^Follow Bamboo/ })).toBeInTheDocument()
  expect(screen.getByText('Gone before potting up').closest('details')).toHaveTextContent('Mushy one')
})

it('starts several from a plant, in one jar', async () => {
  plants = [inWater('g', 'Goldie')]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Add a cutting' }))
  // It asks where it came from first, instead of guessing.
  expect(screen.getByLabelText('Grown from')).toHaveValue('')
  expect(screen.queryByLabelText(/^Species/)).toBeNull()
  pick('Grown from', 'g')
  pick('How many', '3')
  expect(screen.getByText('Potluck will suggest fresh water every 7 days.')).toBeInTheDocument()
  expect(screen.getByLabelText('Where')).toHaveValue('TOGETHER')
  click('Add 3 cuttings')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toMatchObject({
    method: 'POST',
    path: '/api/cuttings',
    body: { parentIds: ['g'], medium: 'WATER', count: 3, on: today(), to: { kind: 'NEW', together: true } },
  })
  await waitFor(() => expect(screen.getByRole('button', { name: 'Goldie cutting' })).toHaveFocus())
})

it('asks what it is when it came from somewhere else', async () => {
  plants = [planted]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Add a cutting' }))
  pick('Grown from', 'ELSEWHERE')
  pick(/^Species/, 'Basil')
  click('Add cutting')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]?.body).toMatchObject({ parentIds: [], species: 'Basil', count: 1 })
})

it('records roots with one tap, and moves to what changed', async () => {
  plants = [inWater('a', 'Sprig', { propagation: started, parents: [goldie] })]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Sprig' }))
  expect(screen.getByText(/^Stem cutting of Goldie, in water for 12 days\./)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Fresh water' })).toBeInTheDocument()
  click('Roots are showing')
  await waitFor(() => expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Roots showing' })).toHaveFocus())
  expect(sent).toEqual([{ method: 'PATCH', path: '/api/plants/a/propagation', body: { rootedOn: today() } }])
  expect(screen.getByRole('button', { name: 'Mark as ready' })).toBeInTheDocument()
})

it('pots up into a new pot in the same room, without asking anything it knows', async () => {
  plants = [inWater('a', 'Sprig', { propagation: { ...started, rootedOn: ago(3) } })]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Sprig' }))
  click('Pot up')
  const form = screen.getByRole('dialog')
  expect(within(form).getByLabelText('Where')).toHaveValue('NEW')
  expect(within(form).getByLabelText(/^Location/)).toHaveValue('k')
  fireEvent.click(within(form).getByRole('button', { name: 'Pot up' }))
  await waitFor(() => expect(sent).toHaveLength(2))
  expect(sent).toMatchObject([
    { path: '/api/containers', body: { type: 'POT', locationId: 'k' } },
    { path: '/api/plants/a/pot-up', body: { to: { kind: 'CONTAINER', containerId: 'pot' }, on: today(), watered: true } },
  ])
})

it("records one that didn't make it", async () => {
  plants = [inWater('a', 'Sprig', { propagation: started })]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Sprig' }))
  click("It didn't make it")
  expect(screen.getByRole('heading', { name: 'What happened to Sprig?' })).toBeInTheDocument()
  // Only one that died has a cause.
  fireEvent.change(screen.getByLabelText('What happened'), { target: { value: 'SOLD' } })
  expect(screen.queryByLabelText(/^Likely cause/)).toBeNull()
  fireEvent.change(screen.getByLabelText('What happened'), { target: { value: 'DIED' } })
  expect(screen.getByLabelText(/^Likely cause/)).toHaveValue('')
  fireEvent.change(screen.getByLabelText(/^Likely cause/), { target: { value: 'TOO_COLD' } })
  click('Save')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toEqual({
    method: 'PUT',
    path: '/api/plants/a/ending',
    body: { how: 'DIED', on: today(), cause: 'TOO_COLD', notes: null },
  })
})

it('follows a plant that was already in water, from the day it went in', async () => {
  plants = [inWater('d', 'Bamboo')]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: /^Follow Bamboo/ }))
  expect(screen.getByLabelText('Started on')).toHaveValue(ago(12))
  click('Save cutting')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toMatchObject({
    method: 'PATCH',
    path: '/api/plants/d/propagation',
    body: { parentIds: [], method: 'STEM_CUTTING', medium: 'WATER', startedOn: ago(12), rootedOn: null },
  })
})

it('keeps past plants out of the list, and can bring one back', async () => {
  window.location.hash = '#plants'
  plants = [inWater('d', 'Bamboo')]
  past = [inWater('e', 'Fernie', { placement: null, ended: { on: ago(1), how: 'GIVEN_AWAY', cause: null, notes: 'To a neighbour' } })]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: /^Past plants/ }))
  expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull()
  click('Fernie')
  expect(await screen.findByText('To a neighbour')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: "It's still here, bring it back" })).toBeInTheDocument()
})

it('says when several plants were lost the same way, and not before', async () => {
  window.location.hash = '#plants'
  const lost = (id: string, cause: LossCause | null, days: number, more: Partial<Plant> = {}) =>
    inWater(id, id, { placement: null, ended: { on: ago(days), how: 'DIED', cause, notes: null }, ...more })
  plants = [inWater('here', 'Bamboo')]
  past = [
    lost('a', 'TOO_MUCH_WATER', 1),
    lost('b', 'TOO_MUCH_WATER', 30),
    lost('c', 'PESTS', 40),
    lost('d', null, 50),
    // Neither a cutting nor an old loss makes it a pattern.
    lost('e', 'TOO_MUCH_WATER', 60, { propagation: started }),
    lost('f', 'TOO_MUCH_WATER', 800),
  ]
  const { unmount } = render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: /^Past plants/ }))
  expect(screen.getAllByText(/Likely too much water$/)).toHaveLength(4)
  expect(screen.queryByText(/plants that died/)).toBeNull()
  unmount()

  past = [...past, lost('g', 'TOO_MUCH_WATER', 70)]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: /^Past plants/ }))
  expect(
    screen.getByText('3 of the 5 plants that died in the last 2 years likely got too much water.'),
  ).toBeInTheDocument()
  expect(screen.getByText(/^Feel the soil before you water/)).toBeInTheDocument()
})

it('shows parents, a cross and later generations together, gone ones too', async () => {
  window.location.hash = '#plants'
  const neon = { id: 'n', nickname: 'Neon', species: null }
  const kid = { id: 'k1', nickname: 'Kid', species: null }
  plants = [
    inWater('g', 'Goldie', { parents: [{ id: 'old', nickname: 'Granny', species: null }] }),
    inWater('n', 'Neon'),
    inWater('k1', 'Kid', { parents: [goldie, neon] }),
    inWater('k2', 'Grandkid', { parents: [kid] }),
  ]
  past = [inWater('old', 'Granny', { placement: null, ended: { on: ago(9), how: 'DIED', cause: null, notes: null } })]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Goldie' }))
  click(/^Family From Granny\s· 2 grown from it$/)
  const sheet = within(screen.getByRole('dialog'))
  expect(sheet.getByRole('button', { name: 'Granny' }).closest('li')).toHaveTextContent('Died on')
  const row = sheet.getByRole('button', { name: 'Kid' }).closest('li')!
  expect(row).toHaveTextContent('With Neon')
  expect(within(row).getByRole('button', { name: 'Grandkid' })).toBeInTheDocument()

  fireEvent.click(sheet.getByRole('button', { name: 'Kid' }))
  click(/^Family From Goldie and Neon/)
  // Back up the family, to the sheet it started from.
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Goldie' }))
  expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' })).toBeInTheDocument()
})

it("sets parents, and doesn't offer what was grown from it", async () => {
  window.location.hash = '#plants'
  plants = [
    inWater('g', 'Goldie'),
    inWater('n', 'Neon'),
    inWater('k1', 'Kid', { parents: [goldie] }),
  ]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Goldie' }))
  click(/^Family/)
  click('Set its parents')
  expect(within(screen.getByLabelText('Grown from')).queryByRole('option', { name: /Kid/ })).toBeNull()
  pick('Grown from', 'n')
  click('Save parents')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toEqual({ method: 'PUT', path: '/api/plants/g/parents', body: { parentIds: ['n'] } })
  expect(await screen.findByRole('heading', { name: 'Family of Goldie' })).toBeInTheDocument()
})

it('leads to what has worked, with the counts first', async () => {
  plants = [
    planted,
    { ...planted, id: 'w', nickname: 'Winner', propagation: { ...started, rootedOn: ago(2), pottedOn: ago(1) }, parents: [] },
  ]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: /^What has worked 1 of 1 worked$/ }))
  const water = screen.getByRole('heading', { name: 'By what they grew in' }).closest('section')!
  expect(water).toHaveTextContent('Water 1 of 1 workedRoots in 10 days (1 timed)')
})
