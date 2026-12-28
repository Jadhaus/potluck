import type { Container, Due, Plant } from '@potluck/shared'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Account } from './Account'
import { App } from './App'
import { today } from './words'

const kim = { id: 'k', name: 'Kim', email: 'kim@example.com' }
const sam = { id: 's', name: 'Sam', email: 'sam@example.com' }
const kitchen = { id: 'kitchen', name: 'Kitchen', environment: 'INDOOR' as const }
const summary = { type: 'POT', material: null, diameterMm: null, location: kitchen } as const
const due: Due = {
  on: today(),
  last: '2026-01-01',
  postponed: null,
  plantId: 'p',
  uncounted: [],
  usual: null,
  numbers: { days: 7, winterDays: null, pausesInWinter: false },
  season: 'ALL_YEAR',
  paused: false,
  winterNow: false,
}
const next = { water: due, fertilizer: { on: null, why: 'NOT_WANTED' } as const, pole: null }

let me: typeof kim | null
let people: (typeof kim)[]
let containers: Container[]
let plants: Plant[]
let sent: { method?: string; path: string; body: unknown }[]

/** A pot that's due, with a plant for each owner. */
function add(name: string, owners: ((typeof kim) | null)[]) {
  const pot = { ...summary, id: name, name }
  const inside = owners.map((owner, i): Plant => ({
    id: `${name}-${i}`,
    nickname: `${name} plant ${i + 1}`,
    species: null,
    owner: owner && { id: owner.id, name: owner.name },
    placement: { id: `${name}-${i}-stay`, kind: 'CONTAINER', container: pot, location: kitchen, startedOn: '2026-01-01', endedOn: null, withClaude: false },
    lastWatering: null,
    guide: null,
    photo: null,
    photoMonths: null,
    schedule: { WATER: null, FERTILIZE: null, CHANGE_WATER: null },
    follows: { WATER: null, FERTILIZE: null, CHANGE_WATER: null },
    fit: null,
    growth: null,
    problems: [],
    propagation: null,
    parents: [],
    ended: null,
    next,
  }))
  containers.push({ ...pot, heightMm: null, hasDrainage: null, soil: null, soilMix: null, recipe: null, light: null, pole: null, plants: inside, lastWatering: null, next })
  plants.push(...inside)
}

beforeEach(() => {
  window.location.hash = ''
  me = kim
  people = [kim, sam]
  containers = []
  plants = []
  sent = []
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit) => {
      if (init.method !== 'GET') {
        sent.push({ method: init.method, path, body: JSON.parse(String(init.body)) })
        return Response.json({ ...plants[0], history: [], care: [] })
      }
      const all: Record<string, unknown> = {
        '/api/me': me,
        '/api/people': people,
        '/api/locations': [kitchen],
        '/api/containers': containers,
        '/api/plants': plants,
        '/api/plants/past': [],
        '/api/season': null,
        '/api/soil-recipes': [],
        '/api/supplies': [],
        '/api/trip': null,
      }
      const detail = { ...plants.find(({ id }) => path.endsWith(id)), history: [], care: [] }
      return Response.json(path in all ? all[path] : detail)
    }),
  )
})

const show = () => render(<Account><App /></Account>)
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const find = (name: string) => screen.findByRole('button', { name })
const rows = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)

describe('whose plants', () => {
  it("narrows Today, with a mixed pot in both people's lists, and remembers it", async () => {
    add('Blue', [kim])
    add('Mixed', [kim, sam])
    add('Red', [sam])
    add('Shared', [null])
    const { unmount } = show()
    fireEvent.click(await find('Mine'))
    expect(rows()).toEqual(['Blue', 'Mixed'])
    expect(screen.getByText('2 to do. 2 more under All.')).toBeInTheDocument()
    click('Shared')
    expect(rows()).toEqual(['Shared'])
    click('Mine')
    unmount()

    me = sam
    show()
    expect(await find('Mine')).toHaveAttribute('aria-pressed', 'true')
    expect(rows()).toEqual(['Mixed', 'Red'])
    click('All')
    expect(screen.getByText('4 to do')).toBeInTheDocument()
  })

  it('narrows the reminders for a new photo too', async () => {
    add('Blue', [kim])
    add('Red', [sam])
    plants = plants.map((plant) => ({ ...plant, photo: { id: 'a', on: '2025-01-01', width: 3, height: 4 }, photoMonths: 1 }))
    show()
    fireEvent.click(await find('All'))
    expect(screen.getAllByRole('button', { name: /^Photos of/, hidden: true })).toHaveLength(2)
    click('Mine')
    expect(screen.getAllByRole('button', { name: /^Photos of/, hidden: true })).toHaveLength(1)
  })

  it.each([
    ['nobody is signed in', () => (me = null)],
    ['there is only one person', () => (people = [kim])],
  ])('changes nothing when %s', async (_when, set) => {
    set()
    localStorage.setItem('potluck-whose', 'MINE')
    add('Blue', [sam])
    show()
    fireEvent.click(await find('Blue'))
    expect(screen.queryByRole('button', { name: 'Mine' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Sam/)).not.toBeInTheDocument()
    click('All details')
    fireEvent.click(await find('Blue plant 1'))
    click('Edit')
    expect(screen.queryByLabelText('Owner')).not.toBeInTheDocument()
  })

  it('picks many at once, and never takes the ones that are taken', async () => {
    add('Blue', [null])
    add('Red', [sam])
    add('Green', [null])
    show()
    fireEvent.click(await find('Mine'))
    click('Choose my plants')
    expect(screen.getByRole('checkbox', { name: 'Red plant 1' })).toHaveAccessibleDescription("Sam's now")
    click('Tick all: Kitchen')
    click('Save')
    await waitFor(() =>
      expect(sent).toEqual([
        { method: 'PATCH', path: '/api/me/plants', body: { add: ['Blue-0', 'Green-0'], remove: [] } },
      ]),
    )
    expect(await screen.findByText('2 plants are yours.')).toBeInTheDocument()
  })

  it("says whose each plant is, and changes one plant's owner", async () => {
    add('Mixed', [kim, sam])
    show()
    fireEvent.click(await find('Mixed'))
    expect(await screen.findByText(/Yours and Sam's/)).toBeInTheDocument()
    click('All details')
    expect(within(screen.getByRole('dialog')).getByText("Sam's")).toBeInTheDocument()
    click('Mixed plant 2')
    click('Edit')
    expect(screen.getByLabelText('Owner')).toHaveValue('s')
    fireEvent.change(screen.getByLabelText('Owner'), { target: { value: '' } })
    click('Save changes')
    await waitFor(() => expect(sent[0]).toMatchObject({ body: { ownerId: null } }))
  })

  it('leaves the owner out when it was not changed', async () => {
    add('Blue', [sam])
    show()
    fireEvent.click(await find('Mine'))
    click('All')
    fireEvent.click(await find('Blue'))
    click('All details')
    click('Blue plant 1')
    click('Edit')
    click('Save changes')
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.body).not.toHaveProperty('ownerId')
  })
})
