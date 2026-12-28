import type { CareEntry, Container, Due, Plant } from '@potluck/shared'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { today } from './words'

const inDays = (days: number) => {
  const date = new Date(`${today()}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
const due = (days: number, more: Partial<Extract<Due, { on: string }>> = {}): Due => ({
  on: inDays(days),
  last: inDays(days - 7),
  postponed: null,
  plantId: 'p',
  uncounted: [],
  usual: null,
  numbers: { days: 7, winterDays: null, pausesInWinter: false },
  season: 'ALL_YEAR',
  paused: false,
  winterNow: false,
  ...more,
})
const none: Due = { on: null, why: 'NO_NUMBER' }
const kitchen = { id: 'k', name: 'Kitchen', environment: 'INDOOR' as const }
const bedroom = { id: 'b', name: 'Bedroom', environment: 'INDOOR' as const }

const summary = { type: 'POT', material: null, diameterMm: null } as const
const watered = (on: string): CareEntry => ({
  id: 'entry',
  kind: 'WATER',
  container: null,
  on,
  amountMl: null,
  customName: null,
  notes: null,
  loggedAt: new Date().toISOString(),
  by: null, withClaude: false,
})

let containers: Container[]
let plants: Plant[]
let requests: { method: string; path: string; body: unknown }[]
let refuse: string | undefined
let checked: { id: string; step: number; askOn: string | null }
let already: { to: string; entry: CareEntry }[] | undefined

/** A pot with one plant of its own. */
function add(name: string, water: Due, fertilizer: Due = none, location: Container['location'] = kitchen) {
  const plant = { id: `${name}-plant`, nickname: `${name} ivy`, species: null }
  const next = { water, fertilizer, pole: null }
  const pot = { ...summary, id: name, name, location }
  containers.push({
    ...pot,
    heightMm: null,
    hasDrainage: null,
    soil: null,
    soilMix: null,
  recipe: null,
    light: null,
    pole: null,
    plants: [plant],
    lastWatering: null,
    next,
  })
  plants.push({
    ...plant,
    placement: {
      id: `${name}-stay`,
      kind: 'CONTAINER',
      container: pot,
      location,
      startedOn: '2026-01-01',
      endedOn: null, withClaude: false,
    },
    lastWatering: null,
    guide: null,
    photo: null,
    photoMonths: null,
    owner: null,
    schedule: { WATER: null, FERTILIZE: null, CHANGE_WATER: null },
    follows: { WATER: null, FERTILIZE: null, CHANGE_WATER: null },
    fit: null,
    growth: null,
    problems: [],
    propagation: null,
    parents: [],
    ended: null,
    next,
  })
}
const change = (name: string, more: Partial<Container>) => {
  containers = containers.map((pot) => (pot.id === name ? { ...pot, ...more } : pot))
}

beforeEach(() => {
  localStorage.clear()
  window.location.hash = ''
  containers = []
  plants = []
  requests = []
  refuse = undefined
  already = undefined
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      if (init && init.method !== 'GET') {
        const body: unknown = init.body ? JSON.parse(String(init.body)) : undefined
        requests.push({ method: init.method ?? '', path, body })
        if (refuse) return Response.json({ error: refuse, already }, { status: 409 })
        if (path.endsWith('/growth')) return Response.json({ ...plants[0], photos: [], history: [], care: [] })
        if (path.endsWith('/soil-checks') && init.method === 'POST') return Response.json(checked)
        return Response.json(path === '/api/care' ? [watered(today())] : { id: 'x' })
      }
      const all: Record<string, unknown> = {
        '/api/locations': [bedroom, kitchen],
        '/api/containers': containers,
        '/api/plants': plants,
        '/api/plants/past': [],
        '/api/season': null,
        '/api/soil-recipes': [],
        '/api/supplies': [],
        '/api/trip': null,
      }
      return Response.json(all[path])
    }),
  )
})

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string | RegExp) => fireEvent.click(button(name))
const said = (words: string) =>
  waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(words))

describe('Today', () => {
  it('opens on what needs doing now, by room, without calling any of it late', async () => {
    add('Blue', due(-20))
    add('Red', due(0), due(-1), bedroom)
    add('Green', due(3))
    add('Grey', due(30))
    render(<App />)
    const room = await screen.findByRole('region', { name: 'Kitchen' })
    expect(within(room).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Blue'])
    expect(within(screen.getByRole('region', { name: 'Bedroom' })).getAllByRole('button', { pressed: false })).toHaveLength(2)
    expect(screen.getByText('3 to do')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Coming up 1' })).toBeInTheDocument()
    expect(screen.queryByText('Grey')).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/late|overdue/i)
  })

  it("asks when someone else finished a job since the list loaded, and doesn't tick it", async () => {
    add('Blue', due(-1), due(-1))
    render(<App />)
    const tick = await screen.findByRole('button', { name: 'Blue fertilized' })
    refuse = 'Already done.'
    already = [{ to: 'Blue', entry: { ...watered(today()), kind: 'FERTILIZE', by: { id: 's', name: 'Sam' } } }]
    fireEvent.click(tick)
    expect(await screen.findByText(/Sam already fertilized it just now/)).toBeInTheDocument()
    expect(button('Log it again')).toBeInTheDocument()
    click('Leave it')
    expect(button('Blue fertilized')).toHaveAttribute('aria-pressed', 'false')
  })

  it('logs a watering with one tap, keeps it in place, and undoes it with another', async () => {
    add('Blue', due(-1))
    add('Red', due(0))
    render(<App />)
    const tick = await screen.findByRole('button', { name: 'Blue watered' })
    change('Blue', { lastWatering: watered(today()), next: { water: due(7), fertilizer: none, pole: null } })
    fireEvent.click(tick)
    fireEvent.click(tick) // A double tap.
    expect(tick).toHaveAttribute('aria-pressed', 'true')
    await said('Blue watered.')
    expect(requests).toEqual([
      {
        method: 'POST',
        path: '/api/care',
        body: { to: [{ kind: 'CONTAINER', containerId: 'Blue' }], kinds: ['WATER'], on: today() },
      },
    ])
    // Also once the new list is here, where it isn't due any more.
    await screen.findByRole('heading', { name: 'Coming up 1' }).catch(() => undefined)
    expect(button('Blue watered')).toBe(tick)
    expect(screen.getByText('1 to do')).toBeInTheDocument()
    expect(screen.queryByText(/Done today/)).not.toBeInTheDocument()

    change('Blue', { lastWatering: null, next: { water: due(-1), fertilizer: none, pole: null } })
    fireEvent.click(tick)
    await said('Blue: undone.')
    expect(requests[1]).toMatchObject({ method: 'DELETE', path: '/api/care/entry' })
    expect(button('Blue watered')).toHaveAttribute('aria-pressed', 'false')
  })

  it('unticks it and says so when it was not saved', async () => {
    add('Blue', due(0))
    refuse = 'Try later.'
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Blue watered' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved. Try later.')
    expect(button('Blue watered')).toHaveAttribute('aria-pressed', 'false')
  })

  it('opens the same details from a row as Plants does', async () => {
    add('Blue', due(-1))
    change('Blue', { name: null })
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Pot with Blue ivy' }))
    click('All details')
    // The plant, with its photos and care guide, and not the pot around it.
    expect(await screen.findByRole('button', { name: /^Its pot/ })).toBeInTheDocument()
  })

  it('puts a job off or skips it, and can bring it back', async () => {
    add('Blue', due(-2))
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Blue' }))
    refuse = 'Try later.'
    click('Skip this time')
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved. Try later.')
    refuse = undefined
    const postponed = { id: 'wait', on: today(), until: inDays(3), damp: false }
    change('Blue', { next: { water: due(-2, { postponed }), fertilizer: none, pole: null } })
    click('In 3 days')
    await said('Blue is back on')
    expect(requests[1]).toEqual({
      method: 'POST',
      path: '/api/postponements',
      body: { to: { kind: 'CONTAINER', containerId: 'Blue' }, job: 'WATER', on: today(), until: inDays(3) },
    })
    expect(screen.getByRole('heading', { name: 'Today' })).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Blue watered' })).not.toBeInTheDocument()
    expect(screen.getByText(/Water in about 3 days, put off/)).toBeInTheDocument()

    change('Blue', { next: { water: due(-2), fertilizer: none, pole: null } })
    click('Bring back Blue, water')
    expect(await screen.findByRole('button', { name: 'Blue watered' })).toBeInTheDocument()
    expect(requests[2]).toMatchObject({ method: 'DELETE', path: '/api/postponements/wait' })
  })

  it('opens a row to say why, and logs it from there', async () => {
    add('Blue', due(-1), due(0))
    render(<App />)
    const row = await screen.findByRole('button', { name: 'Blue' })
    fireEvent.click(row)
    const water = within(screen.getByRole('region', { name: 'Water' }))
    expect(water.getByText(/^7 days after/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Fertilizer' })).toBeInTheDocument()
    fireEvent.click(water.getByRole('button', { name: 'Watered' }))
    await said('Blue watered.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(row).toHaveFocus()
    expect(button('Blue watered')).toHaveAttribute('aria-pressed', 'true')
    expect(button('Blue fertilized')).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(row)
    expect(screen.queryByRole('region', { name: 'Water' })).not.toBeInTheDocument()
    click('All details')
    expect(await screen.findByRole('button', { name: 'Other care' })).toBeInTheDocument()
  })

  describe('soil checks', () => {
    /** Follows the care guide, so what the soil was like can change its dates. */
    function guided(name: string, water: Extract<Due, { on: string }>, learned = 0) {
      const usual = { days: 10, winterDays: 14, pausesInWinter: false }
      add(name, { ...water, plantId: `${name}-plant` })
      plants = plants.map((plant) =>
        plant.id === `${name}-plant`
          ? {
              ...plant,
              guide: 'golden-pothos',
              schedule: { ...plant.schedule, WATER: { ...usual, days: 12, winterDays: 17 } },
              follows: { ...plant.follows, WATER: 'GUIDE' },
              fit: learned ? { usual, by: [], limited: false, learned } : null,
            }
          : plant,
      )
    }
    const damp = { id: 'check', on: inDays(-2), until: today(), damp: true }

    it('asks how the soil is, and says when to check again', async () => {
      guided('Blue', due(0) as never)
      checked = { id: 'check', step: 1, askOn: inDays(2) }
      render(<App />)
      fireEvent.click(await screen.findByRole('button', { name: 'Blue' }))
      // One question: each answer says what it logs, and there's one for not checking.
      expect(screen.queryByRole('button', { name: 'Watered' })).not.toBeInTheDocument()
      expect(button('Bone dry I watered it')).toBeInTheDocument()
      expect(button("Watered, didn't check")).toBeInTheDocument()
      refuse = 'Try later.'
      click(/^Still damp/)
      expect(await screen.findByRole('alert')).toHaveTextContent('Not saved. Try later.')
      refuse = undefined
      click(/^Still damp/)
      await said('Blue: check again on')
      expect(screen.getByRole('status')).toHaveTextContent('Longer waits from now on.')
      expect(requests[1]).toEqual({
        method: 'POST',
        path: '/api/containers/Blue/soil-checks',
        body: { soil: 'DAMP', on: today() },
      })
    })

    it('logs a watering without an answer', async () => {
      guided('Blue', due(0) as never)
      render(<App />)
      fireEvent.click(await screen.findByRole('button', { name: 'Blue' }))
      click("Watered, didn't check")
      await said('Blue watered.')
      expect(requests).toMatchObject([{ path: '/api/care', body: { kinds: ['WATER'] } }])
    })

    it('shows a check instead of a tick once it was damp, and leaves it out of a room', async () => {
      guided('Blue', due(-1, { postponed: damp }) as never)
      guided('Red', due(0) as never)
      guided('Green', due(0) as never)
      render(<App />)
      expect(await screen.findByText('Check the soil')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Blue watered' })).not.toBeInTheDocument()
      click('Log room: Kitchen')
      expect(screen.getByRole('checkbox', { name: 'Blue' })).not.toBeChecked()
      expect(screen.getByRole('checkbox', { name: 'Red' })).toBeChecked()
      click('Cancel')

      checked = { id: 'x', step: 0, askOn: null }
      click('Blue')
      expect(screen.queryByRole('button', { name: /^Watered/ })).not.toBeInTheDocument()
      expect(screen.getByText(/It was still damp on .*, so check again now/)).toBeInTheDocument()
      click(/^Just right/)
      await said('Blue watered.')
    })

    it('takes back an answer from Coming up', async () => {
      guided('Blue', due(0, { postponed: { ...damp, on: today(), until: inDays(2) } }) as never)
      render(<App />)
      expect(await screen.findByText(/Check the soil in about 2 days/)).toBeInTheDocument()
      click('Bring back Blue, check the soil')
      await said('Blue is back in the list.')
      expect(requests).toEqual([{ method: 'DELETE', path: '/api/soil-checks/check', body: undefined }])
    })

    it('says what it learned, and starts over only after asking', async () => {
      guided('Blue', due(4, { usual: inDays(2) }) as never, 2)
      render(<App />)
      fireEvent.click(await screen.findByRole('button', { name: /^Blue/ }))
      expect(screen.getByText(/Usually \d+ days\. Later for staying damp\./)).toBeInTheDocument()
      click(/Check the soil Waits 20% longer/)
      expect(screen.getByText(/about every 12 days, 17 in winter/)).toBeInTheDocument()
      click('Start over')
      expect(button('Keep it')).toHaveFocus()
      click('Keep it')
      expect(button('Start over')).toHaveFocus()
      click('Start over')
      expect(requests).toEqual([])
      click('Start over')
      await said('Its soil checks start over.')
      expect(requests[0]).toMatchObject({ method: 'DELETE', path: '/api/containers/Blue/soil-checks' })
    })
  })

  it('logs a room from its heading, starting with what is due for water', async () => {
    add('Blue', due(-1))
    add('Red', due(0))
    add('Green', due(3))
    add('Grey', due(0), none, bedroom)
    render(<App />)
    expect(await screen.findAllByRole('button', { name: /^Log room/ })).toHaveLength(1)
    click('Log room: Kitchen')
    const ticked = (name: string | RegExp) => screen.getByRole('checkbox', { name })
    expect(ticked('Blue')).toBeChecked()
    expect(ticked('Red')).toBeChecked()
    expect(ticked('Green')).not.toBeChecked()
    click('Save care for 2')
    await said('Kitchen: 2 watered.')
  })

  it('adds what tells two pots apart only when they would read the same', async () => {
    add('One', due(0))
    add('Two', due(0))
    add('Three', due(0), none, bedroom)
    containers = containers.map((pot) => ({ ...pot, name: null }))
    change('One', { material: 'PLASTIC' })
    plants = plants.map((plant) => ({ ...plant, nickname: 'Fern' }))
    render(<App />)
    const room = within(await screen.findByRole('region', { name: 'Kitchen' }))
    expect(room.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Fern', 'Fern'])
    expect(room.getByText('Plastic pot')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Bedroom' })).queryByText(/pot/)).not.toBeInTheDocument()
    const names = screen.getAllByRole('heading', { level: 3 }).map((h) => h.firstElementChild?.getAttribute('aria-label'))
    expect(new Set(names).size).toBe(3)
  })

  it("says what was already done today, and what has no date", async () => {
    add('Blue', due(7, { last: today() }), due(20, { last: today() }))
    change('Blue', { lastWatering: watered(today()) })
    // Skipping counts from today too, but nothing was done.
    const postponed = { id: 'skip', on: today(), until: null, damp: false }
    add('Red', due(20), due(28, { last: today(), postponed }))
    add('Green', none)
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Done today 1' })).toBeInTheDocument()
    expect(screen.getByText(/^Watered and fertilized/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'No watering date 1' })).toBeInTheDocument()
    expect(screen.getByText(/Set how often it needs water/)).toBeInTheDocument()
    expect(screen.getByText(/skipped this time/)).toBeInTheDocument()
  })

  it('forgets a watering made in Plants a moment ago', async () => {
    add('Blue', due(0))
    window.location.hash = '#plants'
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Water Blue' }))
    await said('Blue watered.')
    window.location.hash = '#today'
    expect(await screen.findByRole('heading', { name: 'Done today 1' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Blue watered' })).not.toBeInTheDocument()
  })

  it('leads to Plants when there is nothing yet', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add a pot' }))
    expect(await screen.findByRole('heading', { name: 'Plants' })).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('a round', () => {
  const guided = (name: string, guide: Plant['guide']) => {
    plants = plants.map((plant) => (plant.id === `${name}-plant` ? { ...plant, guide } : plant))
  }
  const start = async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Start a round' }))
  }
  const box = (name: string) => screen.queryByRole('checkbox', { name })
  const posts = () => requests.filter(({ path }) => path === '/api/care').map(({ body }) => body)

  it('goes from room to room, saving each in one go', async () => {
    add('Fern', due(0), due(0))
    add('Ivy', due(-2))
    add('Palm', due(0), none, bedroom)
    await start()
    expect(screen.getByRole('dialog', { name: 'Bedroom' })).toBeInTheDocument()
    click('Save 1, then Kitchen')
    expect(await screen.findByRole('dialog', { name: 'Kitchen' })).toHaveTextContent('Room 2 of 2')
    // Water starts ticked, and fertilizer waits to be asked for.
    expect(box('Fern watered')).toBeChecked()
    expect(box('Fern fertilized')).not.toBeChecked()
    fireEvent.click(box('Fern fertilized')!)
    click('Save 3 and finish')
    await said('Round finished: 4 jobs logged in 2 rooms.')
    expect(posts()).toEqual([
      { to: [{ kind: 'CONTAINER', containerId: 'Palm' }], kinds: ['WATER'], on: today(), seen: [] },
      {
        to: [
          { kind: 'CONTAINER', containerId: 'Fern' },
          { kind: 'CONTAINER', containerId: 'Ivy' },
        ],
        kinds: ['WATER'],
        on: today(),
        seen: [],
      },
      { to: [{ kind: 'CONTAINER', containerId: 'Fern' }], kinds: ['FERTILIZE'], on: today(), seen: [] },
    ])
  })

  it('offers nearly due plants, unticked, only when early water is safe', async () => {
    add('Fern', due(0))
    add('Ivy', due(0))
    for (const [name, guide] of [
      ['Spider', 'spider-plant'],
      ['Snake', 'snake-plant'],
      ['Mystery', null],
    ] as const) {
      add(name, due(1))
      guided(name, guide)
    }
    add('Later', due(3))
    guided('Later', 'spider-plant')
    add('Sealed', due(1))
    guided('Sealed', 'spider-plant')
    change('Sealed', { hasDrainage: false })
    // On its own, being nearly due never adds a room.
    add('Away', due(1), none, bedroom)
    guided('Away', 'spider-plant')
    await start()
    expect(screen.getByRole('dialog', { name: 'Kitchen' })).toHaveTextContent('Room 1 of 1')
    expect(box('Spider watered')).not.toBeChecked()
    for (const name of ['Snake', 'Mystery', 'Later', 'Sealed', 'Away']) {
      expect(box(`${name} watered`)).not.toBeInTheDocument()
    }
  })

  it('unticks what someone else just did, and says so', async () => {
    add('Fern', due(0))
    add('Ivy', due(0))
    await start()
    refuse = 'Already done.'
    already = [{ to: 'Ivy', entry: { ...watered(today()), id: 'theirs' } }]
    click('Save 2 and finish')
    expect(await screen.findByRole('alert')).toHaveTextContent('Someone already did this today for Ivy.')
    expect(box('Ivy watered')).not.toBeChecked()
    refuse = undefined
    click('Save 1 and finish')
    await said('Round finished: 1 job logged in 1 room.')
    expect(posts().at(-1)).toMatchObject({ to: [{ containerId: 'Fern' }], seen: ['theirs'] })
  })
})

describe('new growth', () => {
  const ask = (name: string, growth: Plant['growth'] = { answer: null, ask: true }) => {
    const every = (days: number, winterDays: number | null, pausesInWinter = false) => ({ days, winterDays, pausesInWinter })
    plants = plants.map((plant) =>
      plant.id === `${name}-plant`
        ? { ...plant, growth, schedule: { WATER: every(7, 14), FERTILIZE: every(28, null, true), CHANGE_WATER: null } }
        : plant,
    )
  }
  const posts = () => requests.filter(({ path }) => path.endsWith('/growth'))

  it('is asked one plant at a time, and any can be skipped', async () => {
    for (const name of ['Fern', 'Ivy', 'Palm', 'Sage']) add(name, due(5))
    for (const name of ['Fern', 'Ivy', 'Palm']) ask(name)
    ask('Sage', { answer: null, ask: false })
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'New growth yet? 3 plants' }))
    const sheet = screen.getByRole('dialog', { name: 'New growth yet?' })
    expect(sheet).toHaveTextContent('Plant 1 of 3')
    expect(sheet).toHaveTextContent("From then on: water every 7 days, not 14, and fertilizer starts again.")
    click('New growth Winter is over')
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent('Plant 2 of 3'))
    click('Skip plant')
    expect(screen.getByRole('dialog')).toHaveTextContent('Plant 3 of 3')
    click('Not yet 2 more weeks')
    await said('Palm ivy: 2 more weeks of winter.')
    expect(posts()).toEqual([
      { method: 'PUT', path: '/api/plants/Fern-plant/growth', body: { on: today(), growing: true } },
      { method: 'PUT', path: '/api/plants/Palm-plant/growth', body: { on: today(), growing: false } },
    ])
  })

  it('leaves Today alone the rest of the year', async () => {
    add('Fern', due(0))
    render(<App />)
    await screen.findByText('1 to do')
    expect(screen.queryByRole('button', { name: /New growth/ })).not.toBeInTheDocument()
  })
})
