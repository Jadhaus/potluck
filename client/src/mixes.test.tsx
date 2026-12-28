import type { Container, ContainerDetail, Plant, Recipe, SoilSuggestion, Supply } from '@potluck/shared'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { today } from './words'

const airy: Recipe = {
  id: 'r',
  name: 'Airy mix',
  mix: 'CHUNKY',
  parts: [
    { name: 'Potting mix', parts: 3 },
    { name: 'Orchid bark', parts: 1 },
  ],
  notes: 'Wet it first.',
}
const nothing = { WATER: null, FERTILIZE: null, CHANGE_WATER: null }
const makePot = (id: string, name: string, plants: Container['plants'] = []): Container => ({
  id,
  name,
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
  location: null,
  plants,
  lastWatering: null,
  next: { water: { on: null, why: 'NO_NUMBER' }, fertilizer: { on: null, why: 'NO_NUMBER' }, pole: null },
})
const makePlant = (id: string, nickname: string, pot: Container): Plant => ({
  id,
  nickname,
  species: null,
  placement: {
    id: `stay-${id}`,
    kind: 'CONTAINER',
    container: pot,
    location: null,
    startedOn: '2026-01-01',
    endedOn: null,
    withClaude: false,
  },
  lastWatering: null,
  guide: null,
  photo: null,
  photoMonths: null,
  owner: null,
  schedule: nothing,
  follows: nothing,
  fit: null,
  growth: null,
  problems: [],
  propagation: null,
  parents: [],
  ended: null,
  next: null,
})

let pots: Container[]
let plants: Plant[]
let recipes: Recipe[]
let supplies: Supply[]
let suggestion: SoilSuggestion | null
let sent: { method: string; path: string; body: unknown }[]

const inside = (pot: Container): ContainerDetail => ({ ...pot, history: [], care: [] })

beforeEach(() => {
  localStorage.clear()
  window.location.hash = '#plants'
  const clay = makePot('a', 'Clay pot')
  const ivy = makePlant('1', 'Ivy', clay)
  pots = [{ ...clay, plants: [ivy] }, makePot('b', 'Big pot')]
  plants = [ivy]
  recipes = []
  supplies = []
  suggestion = { mix: 'CHUNKY', plantId: '1', usual: 'STANDARD', why: ['NO_DRAINAGE'], others: [] }
  sent = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, { method, body }: RequestInit) => {
      if (method !== 'GET') {
        sent.push({ method: method!, path, body: body ? JSON.parse(String(body)) : undefined })
        if (path.endsWith('/moves')) {
          plants = [makePlant('1', 'Ivy', pots[1]!)]
          pots = [makePot('a', 'Clay pot'), { ...pots[1]!, plants }]
          return Response.json({ ...plants[0], photos: [], history: [], care: [] })
        }
        if (path.includes('/containers/')) return Response.json(inside(pots.find(({ id }) => path.includes(`/${id}/`))!))
        if (path.startsWith('/api/supplies')) {
          const input = JSON.parse(String(body)) as Partial<Supply>
          const before = supplies.find(({ id }) => path.endsWith(`/${id}`))
          const saved = { id: `new-${supplies.length}`, notes: null, ...before, ...input } as Supply
          supplies = [...supplies.filter((one) => one !== before), saved]
          return Response.json(saved)
        }
        if (method === 'DELETE') {
          recipes = []
          return Response.json({ id: 'r' })
        }
        recipes = [{ ...airy, ...(JSON.parse(String(body)) as Partial<Recipe>) }]
        return Response.json(recipes[0])
      }
      if (path.endsWith('/soil-suggestion')) return Response.json(suggestion)
      const all: Record<string, unknown> = {
        '/api/locations': [],
        '/api/containers': pots,
        '/api/plants': plants,
        '/api/plants/past': [],
        '/api/season': null,
        '/api/soil-recipes': recipes,
        '/api/supplies': supplies,
        '/api/trip': null,
      }
      if (path in all) return Response.json(all[path])
      const pot = pots.find(({ id }) => path === `/api/containers/${id}`)
      return Response.json(pot ? inside(pot) : { ...plants[0], photos: [], history: [], care: [] })
    }),
  )
})

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
async function newSoil() {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Clay pot' }))
  click(/^New soil/)
  return screen.findByLabelText(/^Soil \(/)
}

it('suggests a mix, says why, and works out how much to make', async () => {
  expect(await newSoil()).toHaveValue('CHUNKY')
  expect(screen.getByRole('heading', { name: 'Suggested: chunky mix' })).toBeInTheDocument()
  expect(screen.getByText(/^Ivy usually likes regular potting mix\. But this pot has no drainage holes/)).toBeInTheDocument()

  // Parts until the width is known, and then amounts.
  const row = (name: string) => screen.getByText(name, { selector: 'li > span' }).closest('li')
  expect(row('Orchid bark')).toHaveTextContent('1 part')
  fireEvent.change(screen.getByLabelText(/Width/), { target: { value: '8' } })
  expect(row('Potting mix')).toHaveTextContent('8 cups')
  expect(screen.getByText(/^Enough to fill an 8-inch pot, about 16 cups\./)).toBeInTheDocument()

  click('Save new soil')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toEqual({
    method: 'POST',
    path: '/api/containers/a/fresh-soil',
    body: { on: today(), soilMix: 'CHUNKY', recipeId: null, diameterMm: 203 },
  })
})

it("starts from the home's own recipe for that mix", async () => {
  recipes = [airy]
  expect(await newSoil()).toHaveValue('r')
  expect(screen.getByText('Wet it first.')).toBeInTheDocument()
  click('Save new soil')
  await waitFor(() => expect(sent[0]?.body).toMatchObject({ soilMix: null, recipeId: 'r' }))
})

it("says so when it can't suggest, and still shows what goes in each", async () => {
  suggestion = null
  const soil = await newSoil()
  expect(soil).toHaveValue('')
  expect(screen.getByText(/^Potluck can't suggest a mix/)).toBeInTheDocument()
  fireEvent.change(soil, { target: { value: 'GRITTY' } })
  expect(screen.getByText('Coarse grit')).toBeInTheDocument()
})

it('asks about soil after repotting, and Skip keeps the move', async () => {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Clay pot' }))
  if (!screen.queryByRole('button', { name: 'Move' })) click('Ivy')
  click('Move')
  fireEvent.change(screen.getByLabelText('Where'), { target: { value: 'b' } })
  click('Move plant')
  expect(await screen.findByRole('heading', { name: 'What soil did it get?' })).toBeInTheDocument()
  expect(screen.getByText('Ivy moved to Big pot.')).toBeInTheDocument()
  expect(await screen.findByLabelText('Day')).toHaveValue('2026-01-01')
  click('Skip')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(sent.map(({ path }) => path)).toEqual(['/api/plants/1/moves'])
})

it('keeps recipes under Settings: add from one of ours, then remove', async () => {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('button', { name: /^Soil mixes/ }))
  click('Make your own version of chunky mix')
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'My mix' } })
  click('Take out ingredient 3')
  expect(screen.getByLabelText('Ingredient 2')).toHaveFocus()
  click('Add an ingredient')
  expect(screen.getByLabelText('Ingredient 3')).toHaveFocus()
  fireEvent.change(screen.getByLabelText('Ingredient 3'), { target: { value: 'Pumice' } })
  click('Add recipe')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toEqual({
    method: 'POST',
    path: '/api/soil-recipes',
    body: {
      name: 'My mix',
      mix: 'CHUNKY',
      parts: [
        { name: 'Potting mix', parts: 2 },
        { name: 'Orchid bark', parts: 1 },
        { name: 'Pumice', parts: 1 },
      ],
      notes: null,
    },
  })
  expect(await screen.findByText('My mix added.')).toBeInTheDocument()

  click('Remove My mix')
  const sheet = within(screen.getByRole('dialog'))
  expect(sheet.getByRole('heading', { name: 'Remove My mix?' })).toBeInTheDocument()
  click('Remove recipe')
  expect(await screen.findByText('My mix removed.')).toBeInTheDocument()
  expect(screen.getByText(/^None yet\./)).toBeInTheDocument()
})

const have = (name: string, level: Supply['level'] = 'ENOUGH'): Supply => ({ id: name, name, kind: 'SOIL', level, notes: null })

it("says what's missing for a recipe, once supplies are kept", async () => {
  supplies = [have('potting mix', 'LOW'), have('Perlite', 'OUT')]
  await newSoil()
  const row = (name: string) => screen.getByText(name, { selector: 'li > span' }).closest('li')
  expect(row('Potting mix')).toHaveTextContent('Running low')
  expect(row('Orchid bark')).toHaveTextContent('Not in your supplies')
  expect(row('Perlite')).toHaveTextContent('None left')
  expect(screen.getByText('2 missing.')).toBeInTheDocument()
})

async function settings(row: RegExp) {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('button', { name: row }))
}

it('puts what a recipe is missing on the list to buy', async () => {
  supplies = [have('Potting mix'), have('Perlite', 'OUT')]
  await settings(/^Soil mixes/)
  fireEvent.click(screen.getByRole('button', { name: 'Add to what to buy: Orchid bark' }))
  expect(await screen.findByText('Orchid bark added to what to buy, in Supplies.')).toBeInTheDocument()
  expect(sent.map(({ body }) => body)).toEqual([{ name: 'Orchid bark', kind: 'SOIL', level: 'OUT', notes: null }])
})

it('lists what to buy first, and moves it off the list with one tap', async () => {
  supplies = [have('Coir'), have('Perlite', 'OUT')]
  await settings(/^Supplies 1 to buy/)
  const buy = screen.getByRole('heading', { name: 'To buy' }).closest('section')!
  expect(buy).toHaveTextContent('Perlite None left')
  const sheet = within(screen.getByRole('dialog'))
  expect(sheet.getByRole('heading', { name: 'Empty pots' }).closest('section')).toHaveTextContent('Big pot')
  click('Got more: Perlite')
  await waitFor(() => expect(screen.getByText('Perlite is stocked up.')).toHaveFocus())
  expect(sent[0]).toEqual({ method: 'PATCH', path: '/api/supplies/Perlite', body: { level: 'ENOUGH' } })
  expect(screen.queryByRole('heading', { name: 'To buy' })).toBeNull()
})

it('suggests an empty pot that fits when moving', async () => {
  pots = [{ ...pots[0]!, diameterMm: 152 }, { ...pots[1]!, diameterMm: 203 }]
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Clay pot' }))
  if (!screen.queryByRole('button', { name: 'Move' })) click('Ivy')
  click('Move')
  expect(screen.getByText(/is empty and about 2 inches wider/)).toHaveTextContent('Big pot')
  click('Use this pot')
  expect(screen.getByLabelText('Where')).toHaveValue('b')
  expect(screen.getByLabelText('Where')).toHaveFocus()
  expect(screen.queryByRole('button', { name: 'Use this pot' })).toBeNull()
})
