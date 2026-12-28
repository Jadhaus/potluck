import type { CareEntry, Container, Due, NextCare, Plant, ScheduleNumbers } from '@potluck/shared'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { nearDay, today } from './words'

const summary = { type: 'POT', material: null, diameterMm: null, location: null } as const
const pot = (id: string, name: string, plants: Container['plants'] = []): Container => ({
  ...summary,
  id,
  name,
  heightMm: null,
  hasDrainage: null,
  soil: null,
  soilMix: null,
  recipe: null,
  light: null,
  pole: null,
  plants,
  lastWatering: null,
  next: null,
})
const plant = (id: string, nickname: string, inside: Container | null): Plant => ({
  id,
  nickname,
  species: null,
  placement: {
    id: `stay-${id}`,
    kind: inside ? 'CONTAINER' : 'WATER',
    container: inside && { ...summary, id: inside.id, name: inside.name },
    location: null,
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
  next: null,
})

let data: Record<string, unknown>
let posts: { path: string; body: unknown; method?: string }[]
let refuse: { error: string; field?: string; already?: unknown } | undefined

beforeEach(() => {
  localStorage.clear()
  window.location.hash = '#plants'
  data = {
    '/api/locations': [],
    '/api/containers': [],
    '/api/plants': [],
    '/api/plants/past': [],
    '/api/season': null,
    '/api/soil-recipes': [],
    '/api/supplies': [],
    '/api/trip': null,
  }
  posts = []
  refuse = undefined
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      if (init?.method === 'GET') return Response.json(data[path])
      const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined
      posts.push({ path, body, ...(init?.method !== 'POST' && { method: init?.method }) })
      if (refuse) return Response.json(refuse, { status: 409 })
      return Response.json(data['saved'], { status: 201 })
    }),
  )
})

function sharedPot() {
  const long = pot('a', 'Long pot')
  data['/api/containers'] = [long, pot('b', 'Big pot')]
  data['/api/plants'] = [plant('1', 'Ivy', long), plant('2', 'Fern', long), plant('3', 'Cutting', null)]
  data['saved'] = { ...plant('1', 'Ivy', long), photos: [], history: [], care: [] }
}

/** Opens its row, or for a plant in a named or shared pot, that pot's row and then the plant. */
async function openDetails(name: string, inPot?: string) {
  if (inPot) fireEvent.click(await screen.findByRole('button', { name: inPot }))
  fireEvent.click(await screen.findByRole('button', { name }))
}

async function openMove(name: string, inPot?: string) {
  await openDetails(name, inPot)
  fireEvent.click(screen.getByRole('button', { name: 'Move' }))
}

describe('App', () => {
  it('says what to do first when there is nothing', async () => {
    render(<App />)
    expect(await screen.findByText(/Add a pot first/)).toBeInTheDocument()
  })

  it('shows plants together in a shared pot, and empty pots apart', async () => {
    sharedPot()
    render(<App />)
    const here = await screen.findByRole('region', { name: 'No room set' })
    const long = within(here).getByRole('heading', { name: 'Long pot' }).closest('li')!
    expect(long).toHaveTextContent('Ivy and Fern')
    expect(within(here).getByRole('heading', { name: 'Cutting' })).toBeInTheDocument()
    const vacant = screen.getByRole('region', { name: 'Empty pots' })
    expect(within(vacant).getByRole('button', { name: 'Big pot, empty' })).toBeInTheDocument()

    // Both are listed in the pot, and closing one goes back to it.
    await openDetails('Fern', 'Long pot')
    expect(screen.getByRole('heading', { name: 'Fern' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('heading', { name: 'In this pot' })).toBeInTheDocument()
  })

  it('moves a plant to another pot', async () => {
    sharedPot()
    render(<App />)
    await openMove('Ivy', 'Long pot')
    const where = screen.getByLabelText('Where')
    expect(within(where).queryByText(/Long pot/)).not.toBeInTheDocument()
    fireEvent.change(where, { target: { value: 'b' } })
    fireEvent.change(screen.getByLabelText('Moved on'), { target: { value: '2026-03-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Move plant' }))

    await waitFor(() => expect(screen.queryByLabelText('Where')).not.toBeInTheDocument())
    expect(posts).toEqual([
      {
        path: '/api/plants/1/moves',
        body: { to: { kind: 'CONTAINER', containerId: 'b' }, on: '2026-03-01' },
      },
    ])
  })

  it('points to the field when a move is refused, and keeps the form open', async () => {
    sharedPot()
    refuse = { error: "The move can't be before the plant's last move.", field: 'on' }
    render(<App />)
    await openMove('Ivy', 'Long pot')
    fireEvent.click(screen.getByRole('button', { name: 'Move plant' }))
    expect(posts).toEqual([]) // Nowhere chosen yet.
    fireEvent.change(screen.getByLabelText('Where'), { target: { value: 'b' } })
    fireEvent.click(screen.getByRole('button', { name: 'Move plant' }))
    const day = screen.getByLabelText('Moved on')
    await waitFor(() => expect(day).toBeInvalid())
    expect(day).toHaveAccessibleDescription(refuse.error)
    await waitFor(() => expect(day).toHaveFocus()) // Moves just after the message shows.
    expect(screen.getByLabelText('Where')).toBeInTheDocument()
  })

  it('shows a problem that belongs to no field above the buttons', async () => {
    sharedPot()
    refuse = { error: "That plant doesn't exist." }
    render(<App />)
    await openMove('Ivy', 'Long pot')
    fireEvent.change(screen.getByLabelText('Where'), { target: { value: 'b' } })
    fireEvent.click(screen.getByRole('button', { name: 'Move plant' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(refuse.error)
  })

  it('says what was saved and moves to it', async () => {
    sharedPot()
    render(<App />)
    await openMove('Ivy', 'Long pot')
    fireEvent.change(screen.getByLabelText('Where'), { target: { value: 'b' } })
    const big = pot('b', 'Big pot')
    data['saved'] = { ...plant('1', 'Ivy', big), photos: [], history: [], care: [] }
    // Fern was there already, so its soil was too.
    data['/api/containers'] = [pot('b', 'Big pot', [plant('1', 'Ivy', null), plant('2', 'Fern', null)])]
    data['/api/plants'] = [plant('1', 'Ivy', big), plant('2', 'Fern', big)]
    fireEvent.click(screen.getByRole('button', { name: 'Move plant' }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Ivy moved to Big pot.'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Big pot' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Big pot' }).closest('li')).toHaveClass('just-saved')
  })

  it('still says it saved, and returns to the button, when the list cannot refresh', async () => {
    sharedPot()
    render(<App />)
    const button = await screen.findByRole('button', { name: 'Add' })
    fireEvent.click(button)
    fireEvent.click(screen.getByRole('button', { name: 'A pot' }))
    data['saved'] = { ...pot('new', 'Blue pot'), history: [], care: [] }
    data['/api/plants'] = 'broken'
    fireEvent.click(screen.getByRole('button', { name: 'Add pot' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Blue pot added.'))
    expect(screen.getByRole('alert')).toHaveTextContent("Can't refresh")
    expect(button).toHaveFocus()
  })

  it('goes back to the button that opened it', async () => {
    sharedPot()
    render(<App />)
    const button = await screen.findByRole('button', { name: 'Long pot' })
    await openMove('Fern', 'Long pot')
    expect(screen.getByRole('heading', { name: 'Move Fern' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('heading', { name: 'Fern' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Long pot' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
  })

  it('asks before losing a half-filled form, and closes an untouched one', async () => {
    render(<App />)
    const button = await screen.findByRole('button', { name: 'Add a plant' })
    const escape = () =>
      fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))

    fireEvent.click(button)
    escape()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    fireEvent.click(button)
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Ivy' } })
    screen.getByLabelText('Nickname').focus()
    escape()
    expect(screen.getByRole('button', { name: 'Keep editing' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }))
    expect(screen.getByLabelText('Nickname')).toHaveValue('Ivy')
    expect(screen.getByLabelText('Nickname')).toHaveFocus()

    // A browser may close it without asking first.
    const dialog = screen.getByRole<HTMLDialogElement>('dialog')
    fireEvent(dialog, new Event('cancel', { cancelable: false }))
    dialog.close()
    fireEvent(dialog, new Event('close'))
    expect(dialog.open).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Leave without saving' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(posts).toEqual([])
  })

  it('gives every pot, button and choice its own name, even for identical pots', async () => {
    const bare = (id: string) => ({ ...pot(id, ''), name: null })
    const [a, b, c, d] = [bare('a'), bare('b'), bare('c'), bare('d')]
    const inside = (id: string, nickname: string, container: Container) => ({
      ...plant(id, nickname, container),
      placement: { ...plant(id, nickname, container).placement!, container },
    })
    const basil = { ...pot('e', 'Basil') }
    data['/api/containers'] = [a, b, c, d, basil]
    data['/api/plants'] = [inside('1', 'Basil', a), inside('2', 'Fern', b), inside('3', 'Fern', b)]
    render(<App />)
    await screen.findByRole('button', { name: 'Water Pot with Basil' })

    const names = (role: string) =>
      screen
        .getAllByRole(role)
        .map((el) => (el.querySelector('button') ?? el).getAttribute('aria-label') ?? el.textContent)
    expect(new Set(names('button')).size).toBe(names('button').length)
    expect(new Set(names('heading')).size).toBe(names('heading').length)
    expect(names('button')).toContain('Add a plant to Basil (pot)')

    await openMove('Basil')
    const options = within(screen.getByLabelText('Where')).getAllByRole('option', { hidden: true })
    const words = options.map((option) => option.textContent)
    expect(words).toContain('Empty pot (1 of 2)')
    expect(new Set(words).size).toBe(words.length)
  })

  it('loads by itself once the server is ready', async () => {
    vi.useFakeTimers()
    const ready = fetch
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    render(<App />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(screen.getByRole('alert')).toHaveTextContent('Trying again')

    vi.stubGlobal('fetch', ready)
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(screen.getByText(/Add a pot first/)).toBeInTheDocument()
  })
})

describe('finding a plant', () => {
  const kitchen = { id: 'k', name: 'Kitchen', environment: 'INDOOR' as const }
  const office = { id: 'o', name: 'Café', environment: 'INDOOR' as const }
  const find = (text: string) =>
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: text } })
  const rows = () =>
    screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
  const choose = (name: string) =>
    fireEvent.click(
      within(screen.getByRole('list', { name: 'Show one room' })).getByRole('button', { name }),
    )

  function home() {
    const shelf = { ...pot('a', 'Shelf pot'), location: kitchen }
    const [b, c, d, e] = ['b', 'c', 'd', 'e'].map((id) => ({
      ...pot(id, ''),
      name: null,
      location: office,
    }))
    data['/api/locations'] = [kitchen, office]
    data['/api/containers'] = [shelf, b, c, d, e, { ...pot('f', 'Spare pot'), location: kitchen }]
    data['/api/plants'] = [
      plant('1', 'Ivy', shelf),
      plant('2', 'Moss', shelf),
      { ...plant('3', '', b!), nickname: null, species: 'Zebrina', guide: 'golden-pothos' },
      plant('4', 'Basil', c!),
      plant('5', 'Aloe', d!),
      plant('6', 'Mint', e!),
    ]
  }

  it('finds plants by name, common name or room, and says which one in a shared pot', async () => {
    home()
    render(<App />)
    await screen.findByRole('searchbox')
    expect(rows()).toEqual(['Shelf pot', 'Aloe', 'Basil', 'Mint', 'Zebrina', 'Spare pot'])

    find('moss')
    expect(rows()).toEqual(['Shelf pot'])
    const row = screen.getByRole('heading', { name: 'Shelf pot' }).closest('li')
    expect(row).toHaveTextContent('Moss')
    expect(row).not.toHaveTextContent('Ivy')
    expect(screen.getByText('1 found')).toBeInTheDocument()

    find('POTHOS')
    expect(rows()).toEqual(['Zebrina'])
    expect(screen.getByText(/^Golden pothos/)).toBeInTheDocument()

    find('cafe mi')
    expect(rows()).toEqual(['Mint'])
  })

  it('narrows to a room, and offers the way back when nothing matches', async () => {
    home()
    render(<App />)
    await screen.findByRole('searchbox')
    choose('Kitchen')
    expect(rows()).toEqual(['Shelf pot', 'Spare pot'])
    find('basil')
    expect(screen.getByText('Nothing matches in Kitchen.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show everything' }))
    expect(rows()).toHaveLength(6)
    expect(screen.getByRole('searchbox')).toHaveValue('')
  })

  it('stops narrowing when it would hide what was just saved', async () => {
    home()
    render(<App />)
    await screen.findByRole('searchbox')
    choose('Kitchen')
    fireEvent.click(screen.getByRole('button', { name: 'Add a plant to Spare pot' }))
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Sage' } })
    fireEvent.change(screen.getByLabelText('Where'), { target: { value: 'c' } })
    const sage = plant('7', 'Sage', (data['/api/containers'] as Container[])[2]!)
    data['saved'] = { ...sage, photos: [], history: [], care: [] }
    data['/api/plants'] = [...(data['/api/plants'] as Plant[]), sage]
    fireEvent.click(screen.getByRole('button', { name: 'Add plant' }))
    const saved = await screen.findByRole('button', { name: 'Pot with Basil and Sage' })
    expect(saved).toHaveFocus()
  })

  it('leaves the search out of a short list', async () => {
    sharedPot()
    render(<App />)
    await screen.findByRole('button', { name: 'Long pot' })
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })
})

describe('adding several', () => {
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const type = (label: string | RegExp, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  const kitchen = { id: 'k', name: 'Kitchen', environment: 'INDOOR' as const }

  it('goes from a new pot to its plant to the next pot, without picking the pot', async () => {
    data['/api/locations'] = [kitchen]
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add a pot' }))
    type('Location (optional)', 'k')
    const blue = { ...pot('new', 'Blue pot'), location: kitchen }
    data['saved'] = { ...blue, history: [], care: [] }
    data['/api/containers'] = [blue]
    click('Add pot')

    expect(await screen.findByRole('heading', { name: 'Blue pot added' })).toHaveFocus()
    click('Add a plant to it')
    expect(screen.getByLabelText('Where')).toHaveValue('new')
    click('Cancel')
    click('Add a plant to it')
    type('Nickname', 'Ivy')
    data['saved'] = { ...plant('1', 'Ivy', blue), photos: [], history: [], care: [] }
    data['/api/plants'] = [plant('1', 'Ivy', blue)]
    click('Add plant')

    expect(await screen.findByRole('heading', { name: 'Ivy added to Blue pot' })).toHaveFocus()
    expect(posts[1]).toMatchObject({
      path: '/api/plants',
      body: { nickname: 'Ivy', to: { kind: 'CONTAINER', containerId: 'new' } },
    })
    click('Add another pot')
    expect(screen.getByLabelText('Location (optional)')).toHaveValue('k')
    click('Cancel')
    expect(screen.getByRole('heading', { name: 'Ivy added to Blue pot' })).toBeInTheDocument()
    click('Done')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Blue pot' })).toHaveFocus()
  })

  it('shows the new pot after Done', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add a pot' }))
    data['saved'] = { ...pot('new', 'Blue pot'), history: [], care: [] }
    data['/api/containers'] = [pot('new', 'Blue pot')]
    click('Add pot')
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }))
    expect(screen.getByRole('status')).toHaveTextContent('Blue pot added.')
    expect(screen.getByRole('button', { name: 'Blue pot, empty' })).toHaveFocus()
  })

  it('adds a plant to a pot from its card, and then just closes', async () => {
    data['/api/containers'] = [pot('b', 'Big pot')]
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add a plant to Big pot' }))
    expect(screen.getByLabelText('Where')).toHaveValue('b')
    type('Nickname', 'Ivy')
    data['saved'] = { ...plant('1', 'Ivy', pot('b', 'Big pot')), photos: [], history: [], care: [] }
    data['/api/plants'] = [plant('1', 'Ivy', pot('b', 'Big pot'))]
    click('Add plant')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Ivy added'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('takes centimetres, and remembers them', async () => {
    data['/api/containers'] = [{ ...pot('b', 'Big pot'), diameterMm: 152 }]
    data['/api/containers/b'] = { ...pot('b', 'Big pot'), diameterMm: 152, history: [], care: [] }
    render(<App />)
    expect(await screen.findByText('6-inch pot')).toBeInTheDocument()
    click('Add')
    click('A pot')
    type(/^Width/, '20')
    type('Unit', 'cm')
    expect(screen.getByLabelText(/^Width/)).toHaveValue(20)
    data['saved'] = { ...pot('new', 'Blue pot'), history: [], care: [] }
    click('Add pot')
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }))
    expect(posts[0]?.body).toMatchObject({ diameterMm: 200 })
    expect(screen.getByText('15.2 cm pot')).toBeInTheDocument()

    // Switching the unit converts a saved size, and doesn't change it.
    click('Big pot, empty')
    click('Edit')
    expect(screen.getByLabelText(/^Width/)).toHaveValue(15.2)
    type('Unit', 'in')
    expect(screen.getByLabelText(/^Width/)).toHaveValue(6)
    click('Save changes')
    await waitFor(() => expect(posts).toHaveLength(2))
    expect(posts[1]?.body).toMatchObject({ diameterMm: 152 })
  })

  it('opens More details when the problem is in there', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add a pot' }))
    const name = screen.getByLabelText('Name (optional)')
    expect(name.closest('details')).not.toHaveAttribute('open')
    refuse = { error: 'Too long', field: 'name' }
    click('Add pot')
    await waitFor(() => expect(name).toHaveFocus())
    expect(name.closest('details')).toHaveAttribute('open')
  })
})

describe('fixing mistakes', () => {
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const said = (words: string) =>
    waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(words))

  async function details(name: string, inPot?: string) {
    render(<App />)
    await openDetails(name, inPot)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove' })).toBeEnabled())
  }

  function movedOnce() {
    sharedPot()
    const ivy = plant('1', 'Ivy', pot('a', 'Long pot'))
    const history = [
      { ...ivy.placement!, id: 's2', startedOn: '2026-03-01' },
      { ...plant('1', 'Ivy', pot('b', 'Big pot')).placement!, id: 's1', endedOn: '2026-03-01' },
    ]
    data['/api/plants/1'] = data['saved'] = { ...ivy, photos: [], history, care: [] }
  }

  it('edits a pot without changing what was not touched', async () => {
    const long = { ...pot('a', 'Long pot'), diameterMm: 131, hasDrainage: false, soil: 'Mix' }
    data['/api/containers'] = [long]
    data['/api/containers/a'] = { ...long, history: [], care: [] }
    data['saved'] = { ...long, name: 'Tall pot', history: [], care: [] }
    await details('Long pot, empty')
    click('Edit')
    expect(screen.getByLabelText(/Width/)).toHaveValue(5.2)
    fireEvent.change(screen.getByLabelText('Name (optional)'), { target: { value: 'Tall pot' } })
    click('Save changes')
    await said('Tall pot updated.')
    expect(posts).toEqual([
      {
        method: 'PATCH',
        path: '/api/containers/a',
        body: {
          type: 'POT',
          name: 'Tall pot',
          material: null,
          diameterMm: 131,
          hasDrainage: false,
          soil: 'Mix',
          soilMix: null,
          recipeId: null,
          light: null,
          pole: null,
          locationId: null,
        },
      },
    ])
  })

  it('edits a plant, and goes back to its details on Cancel', async () => {
    movedOnce()
    await details('Ivy', 'Long pot')
    click('Edit')
    click('Cancel')
    expect(await screen.findByRole('heading', { name: /^Where it has lived/ })).toBeInTheDocument()
    click('Edit')
    fireEvent.change(screen.getByLabelText('Species'), { target: { value: 'Hedera helix' } })
    click('Save changes')
    await said('Ivy updated.')
    expect(posts).toEqual([
      {
        method: 'PATCH',
        path: '/api/plants/1',
        body: { nickname: 'Ivy', species: 'Hedera helix' },
      },
    ])
  })

  it('corrects the day and place of a move', async () => {
    movedOnce()
    await details('Ivy', 'Long pot')
    click(/^Correct Long pot/)
    expect(screen.getByLabelText('Where')).toHaveValue('a')
    expect(screen.getByLabelText('Moved on')).toHaveValue('2026-03-01')
    fireEvent.change(screen.getByLabelText('Where'), { target: { value: 'WATER' } })
    fireEvent.change(screen.getByLabelText('Moved on'), { target: { value: '2026-02-01' } })
    click('Save changes')
    await said("Ivy's history corrected.")
    expect(posts).toEqual([
      {
        method: 'PATCH',
        path: '/api/plants/1/stays/s2',
        body: { to: { kind: 'WATER', locationId: null }, on: '2026-02-01' },
      },
    ])
  })

  it('says what happens before removing a move', async () => {
    movedOnce()
    await details('Ivy', 'Long pot')
    click(/^Correct Long pot/)
    click('This move never happened')
    expect(screen.getByText(/staying where it was before: Big pot/)).toBeInTheDocument()
    expect(posts).toEqual([])
    click('Remove move')
    await said("Ivy's history corrected.")
    expect(posts).toEqual([
      { method: 'DELETE', path: '/api/plants/1/stays/s2', body: undefined },
    ])
  })

  it('says what will be lost before removing a plant, then goes to its pot', async () => {
    movedOnce()
    await details('Ivy', 'Long pot')
    click('Remove')
    expect(screen.getByRole('dialog')).toHaveTextContent(/its history: 2 stays since .*2026/)
    click('Keep it')
    expect(posts).toEqual([])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove' })).toBeEnabled())
    click('Remove')
    data['saved'] = { id: '1' }
    data['/api/plants'] = [plant('2', 'Fern', pot('a', 'Long pot'))]
    click('Remove plant')
    await said('Ivy removed.')
    expect(posts).toEqual([{ method: 'DELETE', path: '/api/plants/1', body: undefined }])
    expect(screen.getByRole('button', { name: 'Long pot' })).toHaveFocus()
  })

  it('removes an unused pot, and explains when a used one has to stay', async () => {
    sharedPot()
    data['/api/containers/a'] = {
      ...pot('a', 'Long pot'),
      care: [],
      photos: [],
      history: [
        { id: 's', plant: plant('1', 'Ivy', null), startedOn: '2026-01-01', endedOn: null, withClaude: false },
      ],
    }
    data['/api/containers/b'] = { ...pot('b', 'Big pot'), history: [], care: [] }
    await details('Long pot')
    click('Remove')
    expect(screen.getByRole('dialog')).toHaveTextContent('Ivy has lived in it')
    expect(screen.queryByRole('button', { name: 'Remove pot' })).not.toBeInTheDocument()
    click('Back')
    click('Close')

    click('Big pot, empty')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove' })).toBeEnabled())
    click('Remove')
    data['saved'] = { id: 'b' }
    data['/api/containers'] = [pot('a', 'Long pot')]
    click('Remove pot')
    await said('Big pot removed.')
    expect(posts).toEqual([{ method: 'DELETE', path: '/api/containers/b', body: undefined }])
    expect(screen.getByRole('button', { name: 'Long pot' })).toHaveFocus()
  })

  it('goes to the top after removing the last pot', async () => {
    data['/api/containers'] = [pot('b', 'Big pot')]
    data['/api/containers/b'] = { ...pot('b', 'Big pot'), history: [], care: [] }
    await details('Big pot, empty')
    click('Remove')
    data['saved'] = { id: 'b' }
    data['/api/containers'] = []
    click('Remove pot')
    await said('Big pot removed.')
    expect(screen.getByRole('heading', { name: 'Plants' })).toHaveFocus()
  })
})

describe('care', () => {
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const said = (words: string) =>
    waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(words))
  const care = (id: string, on: string, more: Partial<CareEntry> = {}): CareEntry => ({
    id,
    kind: 'WATER',
    container: null,
    on,
    amountMl: null,
    customName: null,
    notes: null,
    loggedAt: new Date().toISOString(),
    by: null, withClaude: false,
    ...more,
  })
  const inLongPot = { container: { ...summary, id: 'a', name: 'Long pot' } }

  it('waters a pot with one tap, once, and can undo it', async () => {
    sharedPot()
    render(<App />)
    data['saved'] = [care('w', today(), inLongPot)]
    const button = await screen.findByRole('button', { name: 'Water Long pot' })
    button.focus()
    fireEvent.click(button)
    fireEvent.click(button) // A double tap.
    await said('Long pot watered.')
    expect(posts).toEqual([
      {
        path: '/api/care',
        body: { to: [{ kind: 'CONTAINER', containerId: 'a' }], kinds: ['WATER'], on: today() },
      },
    ])
    expect(button.closest('li')).toHaveTextContent('Watered just now')
    expect(button).toHaveFocus()

    click('Watered today: Long pot')
    expect(posts).toHaveLength(1)
    data['saved'] = { id: 'w' }
    click('Undo watering')
    await said('Watering undone for Long pot.')
    expect(posts[1]).toMatchObject({ method: 'DELETE', path: '/api/care/w' })
    expect(screen.getByRole('button', { name: 'Water Long pot' })).toBeInTheDocument()
  })

  it('logs another watering on the same day when asked', async () => {
    sharedPot()
    data['/api/containers'] = [
      { ...pot('a', 'Long pot'), lastWatering: care('w', today(), inLongPot) },
    ]
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Watered today: Long pot' }))
    data['saved'] = [care('w2', today(), inLongPot)]
    click('Log another watering')
    await said('Long pot watered.')
    expect(posts).toMatchObject([{ body: { seen: ['w'] } }])
  })

  describe('when someone else did it first', () => {
    const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
    const sams = (id: string, minutes: number) =>
      care(id, today(), { ...inLongPot, loggedAt: ago(minutes), by: { id: 's', name: 'Sam' } })
    const already = (entry: CareEntry) => ({ error: 'Already done.', already: [{ to: 'a', entry }] })
    beforeEach(() => {
      // Noon, so "2 hours ago" is still today whenever this runs.
      vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 5, 1, 12) })
      sharedPot()
    })

    it('says who and when on the row, in details and before another', async () => {
      data['/api/containers'] = [{ ...pot('a', 'Long pot'), lastWatering: sams('w', 125) }]
      render(<App />)
      const row = (await screen.findByRole('button', { name: 'Long pot' })).closest('li')!
      expect(row).toHaveTextContent('Watered 2 hours ago by Sam')
      click('Watered today: Long pot')
      expect(screen.getByRole('dialog')).toHaveTextContent('Watered 2 hours ago by Sam')
      click('Close')
      click('Long pot')
      expect(screen.getByRole('dialog')).toHaveTextContent('Watered 2 hours ago by Sam')
    })

    it('asks before a second watering when the list was out of date', async () => {
      render(<App />)
      refuse = already(sams('w', 5))
      const water = await screen.findByRole('button', { name: 'Water Long pot' })
      data['/api/containers'] = [{ ...pot('a', 'Long pot'), lastWatering: sams('w', 5) }]
      fireEvent.click(water)
      expect(await screen.findByRole('heading', { name: 'Long pot was already watered' })).toHaveFocus()
      expect(screen.getByText("Sam already watered it 5 minutes ago. Yours wasn't saved.")).toBeInTheDocument()
      click('Leave it')
      expect(screen.getByRole('button', { name: 'Long pot' })).toHaveFocus()
      // The list has caught up.
      expect(await screen.findByRole('button', { name: 'Watered today: Long pot' })).toBeInTheDocument()
      expect(posts).toHaveLength(1)
    })

    it('logs another when asked, and asks again if there is a newer one', async () => {
      render(<App />)
      refuse = already(sams('w', 5))
      fireEvent.click(await screen.findByRole('button', { name: 'Long pot' }))
      click('Water')
      await screen.findByText(/5 minutes ago/)
      refuse = already(sams('w2', 1))
      click('Log another watering')
      await screen.findByText(/1 minute ago/)
      refuse = undefined
      data['saved'] = []
      click('Log another watering')
      await said('Long pot watered.')
      expect(posts.slice(1)).toMatchObject([{ body: { seen: ['w'] } }, { body: { seen: ['w2'] } }])
    })

    it('asks in the form too, and saving again is enough', async () => {
      render(<App />)
      fireEvent.click(await screen.findByRole('button', { name: 'Long pot' }))
      click('Other care')
      fireEvent.click(screen.getByRole('checkbox', { name: 'Watered' }))
      refuse = already(sams('w', 0))
      click('Save care')
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Sam already watered it just now. Save again to log it anyway.',
      )
      refuse = undefined
      data['saved'] = []
      click('Save care')
      await said('Long pot: watered.')
      expect(posts[1]).toMatchObject({ body: { seen: ['w'] } })
    })
  })

  it('says next to the pot when a watering was not saved', async () => {
    sharedPot()
    refuse = { error: 'Try later.' }
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Water Long pot' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Not saved. Try later.')
    expect(alert.closest('li')).toContainElement(screen.getByRole('heading', { name: 'Long pot' }))
    expect(screen.getByRole('button', { name: 'Water Long pot' })).toBeInTheDocument()
  })

  it('refreshes on coming back, so yesterday never reads as today', async () => {
    sharedPot()
    render(<App />)
    await screen.findByRole('button', { name: 'Water Long pot' })
    data['/api/containers'] = [
      { ...pot('a', 'Long pot'), lastWatering: care('w', today(), inLongPot) },
    ]
    fireEvent(document, new Event('visibilitychange'))
    await screen.findByRole('button', { name: 'Watered today: Long pot' })
  })

  it('keeps a watering when an older list arrives after it', async () => {
    sharedPot()
    render(<App />)
    const button = await screen.findByRole('button', { name: 'Water Long pot' })
    const usual = fetch
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    const old = JSON.stringify(data['/api/containers'])
    let first = true
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string, init?: RequestInit) => {
        if (path !== '/api/containers' || !first) return usual(path, init)
        first = false
        await held
        return new Response(old, { headers: { 'Content-Type': 'application/json' } })
      }),
    )
    fireEvent(document, new Event('visibilitychange'))
    const watered = care('w', today(), inLongPot)
    data['saved'] = [watered]
    fireEvent.click(button)
    await said('Long pot watered.')
    data['/api/containers'] = [{ ...pot('a', 'Long pot'), lastWatering: watered }]
    await act(async () => {
      release()
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    expect(screen.getByRole('button', { name: 'Watered today: Long pot' })).toBeInTheDocument()
  })

  it('offers watering only where it belongs', async () => {
    sharedPot()
    render(<App />)
    await screen.findByRole('button', { name: 'Water Cutting' }) // It has no pot.
    expect(screen.queryByRole('button', { name: 'Water Ivy' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Water Big pot' })).not.toBeInTheDocument()
  })

  it("shows, but never undoes, the watering a plant got in its old pot", async () => {
    sharedPot()
    data['/api/plants'] = (data['/api/plants'] as Plant[]).map((item) =>
      item.nickname === 'Cutting' ? { ...item, lastWatering: care('w', today(), inLongPot) } : item,
    )
    render(<App />)
    const button = await screen.findByRole('button', { name: 'Water Cutting' })
    expect(button.closest('li')).toHaveTextContent('Last watered today')
  })

  it('offers soil care in the ground, but not in water', async () => {
    sharedPot()
    const cutting = (data['/api/plants'] as Plant[]).find((item) => item.nickname === 'Cutting')!
    const placement = { ...cutting.placement!, kind: 'GROUND' as const }
    data['/api/plants'] = [cutting, { ...cutting, id: '9', nickname: 'Lavender', placement }]
    render(<App />)
    for (const [name, count] of [
      ['Cutting', 0],
      ['Lavender', 1],
    ] as const) {
      await openDetails(name)
      click('Other care')
      expect(screen.queryAllByRole('checkbox', { name: 'Changed the soil' })).toHaveLength(count)
      click('Cancel')
      click('Close')
    }
  })

  it('logs several things at once', async () => {
    sharedPot()
    data['/api/containers/a'] = { ...pot('a', 'Long pot'), history: [], care: [] }
    render(<App />)
    await openDetails('Long pot')
    click('Other care')
    click('Save care')
    expect(await screen.findByRole('alert')).toHaveTextContent('Tick at least one')
    expect(posts).toEqual([])

    for (const name of ['Watered', 'Fertilized', 'Something else']) {
      fireEvent.click(screen.getByRole('checkbox', { name }))
    }
    const type = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } })
    type('What else did you do?', 'Added a stake')
    type('Water, in ml (optional)', '500')
    type('Day', '2026-03-01')
    data['saved'] = []
    click('Save care')
    await said('Long pot: watered, fertilized, added a stake.')
    expect(posts).toEqual([
      {
        path: '/api/care',
        body: {
          to: [{ kind: 'CONTAINER', containerId: 'a' }],
          kinds: ['WATER', 'FERTILIZE', 'CUSTOM'],
          on: '2026-03-01',
          amountMl: 500,
          customName: 'Added a stake',
          notes: null,
          seen: [],
        },
      },
    ])
  })

  it("logs a plant's care and its pot's in one form", async () => {
    sharedPot()
    data['/api/containers'] = (data['/api/containers'] as Container[]).map((item) =>
      item.id === 'a' ? { ...item, plants: data['/api/plants'] as never } : item,
    )
    render(<App />)
    await openDetails('Ivy', 'Long pot')
    click('Other care')
    expect(screen.getByText(/counts for every plant in it/)).toBeInTheDocument()
    for (const name of ['Watered', 'Pruned']) fireEvent.click(screen.getByRole('checkbox', { name }))
    data['saved'] = []
    click('Save care')
    await said('Ivy: watered, pruned.')
    expect(posts).toMatchObject([
      { path: '/api/care', body: { to: [{ kind: 'PLANT', plantId: '1' }], withPot: true, kinds: ['WATER', 'PRUNE'] } },
    ])
  })

  it("shows a plant its own care and its pot's, and corrects or removes an entry", async () => {
    sharedPot()
    const ivy = plant('1', 'Ivy', pot('a', 'Long pot'))
    data['/api/plants/1'] = {
      ...ivy,
      photos: [],
      history: [ivy.placement],
      care: [
        care('c1', '2026-03-05', { ...inLongPot, amountMl: 300 }),
        care('c2', '2026-03-05', inLongPot),
        care('c3', '2026-03-01', { kind: 'PRUNE', notes: 'Leggy' }),
        ...['c4', 'c5', 'c6'].map((id) => care(id, '2026-02-01', inLongPot)),
      ],
    }
    render(<App />)
    await openDetails('Ivy', 'Long pot')
    const dialog = screen.getByRole('dialog')
    await within(dialog).findByText('Leggy')
    expect(within(dialog).getByText(/300 ml.*Its pot/)).toBeInTheDocument()
    expect(within(dialog).getAllByText('Watered')).toHaveLength(4)
    click('Show all 6')
    expect(within(dialog).getAllByText('Watered')).toHaveLength(5)
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.id)
    const corrections = names.filter((name) => name.startsWith('Correct'))
    expect(new Set(corrections).size).toBe(7)

    click(/^Correct Pruned/)
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-03-02' } })
    data['saved'] = care('c3', '2026-03-02', { kind: 'PRUNE' })
    click('Save changes')
    await said('Care corrected for Ivy.')
    expect(posts).toEqual([
      { method: 'PATCH', path: '/api/care/c3', body: { on: '2026-03-02', notes: 'Leggy' } },
    ])

    await openDetails('Ivy', 'Long pot')
    await screen.findByText('Leggy')
    click(/^Correct Pruned/)
    click('Remove this entry')
    data['saved'] = { id: 'c3' }
    click('Remove entry')
    await waitFor(() => expect(posts[1]).toMatchObject({ method: 'DELETE', path: '/api/care/c3' }))
  })

  it('counts the care that goes with a plant or pot', async () => {
    sharedPot()
    const ivy = plant('1', 'Ivy', pot('a', 'Long pot'))
    const own = care('c3', '2026-03-01', { kind: 'PRUNE' })
    data['/api/plants/1'] = {
      ...ivy,
      photos: [],
      history: [ivy.placement],
      care: [care('c1', '2026-03-05', inLongPot), own],
    }
    data['/api/containers/b'] = {
      ...pot('b', 'Big pot'),
      photos: [],
      history: [],
      care: [care('c4', '2026-03-05'), care('c5', '2026-03-05')],
    }
    const ask = async (name: string, inPot?: string) => {
      await openDetails(name, inPot)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Remove' })).toBeEnabled())
      click('Remove')
    }
    render(<App />)
    await ask('Ivy', 'Long pot')
    expect(screen.getByRole('dialog')).toHaveTextContent('and 1 care entry of its own.')
    click('Keep it')
    click('Back')
    click('Close')
    await ask('Big pot, empty')
    expect(screen.getByRole('dialog')).toHaveTextContent('with 2 care entries.')
  })

  it('waters from the details, and says there when it was not saved', async () => {
    sharedPot()
    data['/api/plants/1'] = data['saved']
    render(<App />)
    await openDetails('Ivy', 'Long pot')
    refuse = { error: 'Try later.' }
    click('Water the pot')
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved. Try later.')
    refuse = undefined
    data['saved'] = [care('w', today(), inLongPot)]
    data['/api/containers'] = [
      { ...pot('a', 'Long pot'), lastWatering: care('w', today(), inLongPot) },
    ]
    click('Water the pot')
    await said('Long pot watered.')
    expect(posts[1]).toEqual({
      path: '/api/care',
      body: { to: [{ kind: 'CONTAINER', containerId: 'a' }], kinds: ['WATER'], on: today() },
    })

    // A second tap that day asks first.
    await openDetails('Long pot')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Watered today' }))
    expect(screen.getByRole('button', { name: 'Undo watering' })).toBeInTheDocument()
    expect(posts).toHaveLength(2)
  })

  it('offers an empty pot a plant instead of water', async () => {
    sharedPot()
    render(<App />)
    await openDetails('Big pot, empty')
    const sheet = within(screen.getByRole('dialog'))
    expect(sheet.queryByRole('button', { name: 'Water' })).not.toBeInTheDocument()
    fireEvent.click(sheet.getByRole('button', { name: 'Add a plant' }))
    expect(screen.getByLabelText('Where')).toHaveValue('b')
  })
})

describe('a whole room', () => {
  const kitchen = { id: 'k', name: 'Kitchen', environment: 'INDOOR' as const }
  const office = { id: 'o', name: 'Office', environment: 'INDOOR' as const }
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name })
  const openRoom = async (name = 'Kitchen') => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: `Log room: ${name}` }))
  }
  const choose = (id: string) =>
    fireEvent.change(screen.getByLabelText('Room'), { target: { value: id } })

  function home() {
    const watered: CareEntry = {
      id: 'w',
      kind: 'WATER',
      container: null,
      on: today(),
      amountMl: null,
      customName: null,
      notes: null,
      loggedAt: new Date().toISOString(),
      by: null, withClaude: false,
    }
    const inside = (id: string, name: string) => [{ id, nickname: name, species: null }]
    const [a, b, c] = [
      { ...pot('a', 'Long pot', inside('1', 'Ivy')), location: kitchen },
      { ...pot('b', 'Big pot', inside('2', 'Fern')), location: kitchen, lastWatering: watered },
      { ...pot('c', 'Desk pot', inside('4', 'Zed')), location: office },
    ]
    const cutting = plant('3', 'Cutting', null)
    data['/api/locations'] = [kitchen, office, { ...office, id: 'x', name: 'Unused room' }]
    data['/api/containers'] = [a, b, c, { ...pot('d', 'Spare pot'), location: kitchen }]
    data['/api/plants'] = [
      plant('1', 'Ivy', a!),
      plant('2', 'Fern', b!),
      { ...cutting, placement: { ...cutting.placement!, location: kitchen } },
      plant('4', 'Zed', c!),
      plant('5', 'Stray', null),
    ]
    data['saved'] = []
  }

  it('logs what is still ticked, in one go', async () => {
    home()
    await openRoom()
    const rooms = within(screen.getByLabelText('Room')).getAllByRole('option')
    expect(rooms.map((option) => option.textContent)).toEqual([
      'Choose a room',
      'Kitchen',
      'Office',
      'No room set',
    ])
    expect(screen.getByLabelText('Room')).toHaveValue('k')
    expect(screen.queryByRole('checkbox', { name: /Spare pot|Desk pot/ })).not.toBeInTheDocument()
    expect(box('Long pot')).toBeChecked()
    expect(box('Long pot')).toHaveAccessibleDescription('Ivy')
    expect(box('Big pot')).not.toBeChecked() // Already watered today.
    expect(box('Cutting')).toBeChecked()

    fireEvent.click(box('Fertilized'))
    fireEvent.click(box('Cutting'))
    fireEvent.click(box('Big pot'))
    click('Save care for 2')
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Kitchen: 2 watered and fertilized.'),
    )
    expect(posts).toEqual([
      {
        path: '/api/care',
        body: {
          to: [
            { kind: 'CONTAINER', containerId: 'a' },
            { kind: 'CONTAINER', containerId: 'b' },
          ],
          kinds: ['WATER', 'FERTILIZE'],
          on: today(),
          seen: [],
        },
      },
    ])
    expect(screen.getByRole('button', { name: 'Log room: Kitchen' })).toHaveFocus()
  })

  it('unticks what someone else watered since, and only that', async () => {
    home()
    await openRoom()
    const entry = (id: string) => ({
      id, kind: 'WATER', container: null, on: today(), amountMl: null, customName: null, notes: null,
      loggedAt: new Date().toISOString(), by: null, withClaude: false,
    })
    refuse = { error: 'Already done.', already: [{ to: 'a', entry: entry('w') }] }
    click('Save care for 2')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Long pot was already watered that day, so it's unticked now.",
    )
    expect(box('Long pot')).not.toBeChecked()
    expect(box('Long pot').closest('label')).toHaveTextContent('Watered just now')
    refuse = undefined
    click('Save care for 1')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Kitchen: 1 watered.'))
  })

  it('only leaves out what was watered that same day', async () => {
    home()
    data['/api/care/watered?on=2026-01-05'] = ['a']
    await openRoom()
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-01-05' } })
    expect(box('Big pot')).toBeChecked()
    // Looked up, because the list only knows the latest watering.
    click('Save care for 3')
    expect(await screen.findByRole('alert')).toHaveTextContent('Still checking')
    await waitFor(() => expect(box('Long pot')).not.toBeChecked())
    expect(posts).toEqual([])
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: today() } })
    expect(box('Long pot')).toBeChecked()
    expect(box('Big pot')).not.toBeChecked()
    // Fertilizing is a different job.
    fireEvent.click(box('Watered'))
    fireEvent.click(box('Fertilized'))
    expect(box('Big pot')).toBeChecked()
  })

  it('says when it could not check an earlier day', async () => {
    home()
    data['/api/care/watered?on=2026-01-05'] = 'broken'
    await openRoom()
    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-01-05' } })
    expect(await screen.findByText(/Couldn't check/)).toBeInTheDocument()
    click('Save care for 3')
    await waitFor(() => expect(posts).toHaveLength(1))
  })

  it('says what is missing, and what was refused', async () => {
    home()
    await openRoom()
    choose('o')
    fireEvent.click(box('Desk pot'))
    click('Save care')
    expect(await screen.findByRole('alert')).toHaveTextContent('Tick at least one pot or plant.')
    fireEvent.click(box('Desk pot'))
    refuse = { error: 'Zed was in a pot that day.', field: 'on' }
    click('Save care for 1')
    await waitFor(() => expect(screen.getByLabelText('Day')).toBeInvalid())
    expect(box('Desk pot')).toBeChecked()
  })

  it('is only offered where there is more than one thing to care for', async () => {
    home()
    render(<App />)
    await screen.findByRole('button', { name: 'Log room: Kitchen' })
    expect(screen.queryByRole('button', { name: 'Log room: Office' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Log room: Empty pots' })).not.toBeInTheDocument()
  })
})

describe('due dates', () => {
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const inDays = (days: number) => {
    const date = new Date(`${today()}T00:00:00Z`)
    date.setUTCDate(date.getUTCDate() + days)
    return date.toISOString().slice(0, 10)
  }
  const every = (days: number, more: Partial<ScheduleNumbers> = {}): ScheduleNumbers => ({
    days,
    winterDays: null,
    pausesInWinter: false,
    ...more,
  })
  const due = (days: number, more: Partial<Extract<Due, { on: string }>> = {}): Due => ({
    on: inDays(days),
    last: inDays(days - 7),
    plantId: '1',
    postponed: null,
    uncounted: [],
    usual: null,
    numbers: every(7),
    season: 'ALL_YEAR',
    paused: false,
    winterNow: false,
    ...more,
  })
  const none: Due = { on: null, why: 'NO_NUMBER' }
  const schedule = { WATER: null, FERTILIZE: null, CHANGE_WATER: null }
  const owns = (numbers: Plant['schedule']) => ({
    schedule: numbers,
    follows: {
      WATER: numbers.WATER && ('OWN' as const),
      FERTILIZE: numbers.FERTILIZE && ('OWN' as const),
      CHANGE_WATER: numbers.CHANGE_WATER && ('OWN' as const),
    },
  })

  /** Ivy and Fern share a pot. The cutting is in water. */
  function show(next: NextCare, ivy = schedule as Plant['schedule'], fern = schedule as Plant['schedule']) {
    const long = { ...pot('a', 'Long pot'), next }
    data['/api/containers'] = [long]
    data['/api/containers/a'] = { ...long, history: [], care: [] }
    data['/api/plants'] = [
      { ...plant('1', 'Ivy', long), ...owns(ivy), next },
      { ...plant('2', 'Fern', long), ...owns(fern), next },
      { ...plant('3', 'Cutting', null), next: { water: due(-2), fertilizer: null, pole: null } },
    ]
    data['saved'] = { ...plant('1', 'Ivy', long), schedule: ivy, photos: [], history: [], care: [] }
    render(<App />)
  }
  const details = async (name = 'Long pot') => {
    await openDetails(name)
    return within(await screen.findByRole('dialog'))
  }

  it('says when each pot is next due, without calling it late', async () => {
    show({ water: due(3), fertilizer: none, pole: null })
    expect(await screen.findByText(/Water in about 3 days$/)).toBeInTheDocument()
    expect(screen.getByText('Ready for fresh water')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/late|overdue/i)
  })

  it('explains the date, whose it is, and warns when plants need different care', async () => {
    const numbers = every(7, { winterDays: 14 })
    show(
      { pole: null, water: due(4, { last: inDays(-7), numbers, season: 'BETWEEN' }), fertilizer: due(90, {
          paused: true,
          // As the server sends it when it was already due before winter.
          season: 'GROWING',
          last: inDays(-120),
          numbers: every(28, { pausesInWinter: true }),
          uncounted: ['2'],
        }),
      },
      { ...schedule, WATER: numbers },
      { ...schedule, WATER: every(21) },
    )
    const sheet = await details()
    expect(
      await sheet.findByText(
        `11 days after ${nearDay(inDays(-7))}: between 7 in the growing season and 14 in winter. This is for Ivy, which needs it first.`,
      ),
    ).toBeInTheDocument()
    expect(sheet.getByText(/Fertilizer is paused for winter, back around/)).toBeInTheDocument()
    expect(
      sheet.getByText(
        `Every 28 days, last on ${nearDay(inDays(-120))}. It waits until winter is over. This is for Ivy. Not counted, with no date yet: Fern.`,
      ),
    ).toBeInTheDocument()
    expect(sheet.getByText('These plants need different care')).toBeInTheDocument()
    expect(sheet.getByText('Water every 7 days, every 14 days in winter.')).toBeInTheDocument()
    expect(sheet.getByRole('button', { name: "Set when it's winter" })).toBeInTheDocument()
  })

  it('saves a schedule, then asks about winter once it matters', async () => {
    show({ water: none, fertilizer: none, pole: null })
    expect(await screen.findByText(/No date yet$/)).toBeInTheDocument()
    await details()
    fireEvent.click(await screen.findByRole('button', { name: 'Set schedule for Ivy' }))
    fireEvent.change(screen.getByLabelText(/^Days between waterings/), { target: { value: '7' } })
    fireEvent.change(screen.getByLabelText('Watering in winter'), { target: { value: 'DIFFERENT' } })
    fireEvent.change(screen.getByLabelText('Days between waterings in winter'), { target: { value: '14' } })
    const WATER = every(7, { winterDays: 14 })
    data['saved'] = { ...(data['saved'] as object), schedule: { ...schedule, WATER } }
    click('Save schedule')
    await screen.findByRole('heading', { name: 'When is it winter?' })
    expect(posts).toEqual([
      { method: 'PATCH', path: '/api/plants/1/schedule', body: { WATER, FERTILIZE: null } },
    ])

    // Skipping the question still says the schedule was saved.
    click('Skip')
    expect(screen.getByRole('status')).toHaveTextContent('Schedule saved for Ivy.')
    data['/api/plants'] = [
      plant('3', 'Cutting', null),
      { ...plant('1', 'Ivy', pot('a', 'Long pot')), schedule: { ...schedule, WATER } },
    ]
    fireEvent(document, new Event('visibilitychange'))
    click('Settings')
    click('Winter Not set')
    fireEvent.change(screen.getByLabelText('Latitude, in whole degrees'), { target: { value: '34' } })
    fireEvent.change(screen.getByLabelText('North or south of the equator'), { target: { value: 'S' } })
    data['saved'] = { kind: 'DAY_LENGTH', latitude: -34 }
    data['/api/season'] = data['saved']
    click('Save setting')
    // Back in Settings, where the row shows it.
    expect(await screen.findByRole('button', { name: 'Winter From day length' })).toBeInTheDocument()
    expect(await screen.findByText('Winter setting saved.')).toBeInTheDocument()
    expect(posts[1]).toEqual({
      method: 'PUT',
      path: '/api/season',
      body: { kind: 'DAY_LENGTH', latitude: -34 },
    })
  })
})

describe('the care guide', () => {
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  const desk = pot('a', 'Desk pot')
  const pothos = (more: Partial<Plant> = {}): Plant => ({
    ...plant('1', 'Goldie', desk),
    species: 'Epipremnum aureum',
    guide: 'golden-pothos',
    schedule: {
      WATER: { days: 10, winterDays: 14, pausesInWinter: false },
      FERTILIZE: { days: 60, winterDays: null, pausesInWinter: true },
      CHANGE_WATER: null,
    },
    follows: { WATER: 'GUIDE', FERTILIZE: 'GUIDE', CHANGE_WATER: null },
    next: { water: { on: null, why: 'NEVER_DONE' }, fertilizer: { on: null, why: 'NEVER_DONE' }, pole: null },
    ...more,
  })
  /** One pot with this in it. */
  function home(one: Plant) {
    const withPlant = { ...desk, plants: [{ id: one.id, nickname: one.nickname, species: one.species }], next: one.next }
    data['/api/containers'] = [withPlant]
    data['/api/containers/a'] = { ...withPlant, history: [], care: [] }
    data['/api/plants'] = [one]
    data['saved'] = { ...one, photos: [], history: [], care: [] }
  }
  const openSheet = async () => {
    await openDetails('Desk pot')
    return within(await screen.findByRole('dialog'))
  }

  it('finds the guide while adding a plant, then asks what the first date needs', async () => {
    data['/api/containers'] = [desk]
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /Add a plant to Desk pot/ }))
    type('Species', 'Epipremnum pinnatum')
    expect(screen.getByLabelText(/^Care guide/)).toHaveValue('')
    type('Species', 'Epipremnum aureum')
    expect(screen.getByLabelText(/^Care guide/)).toHaveValue('golden-pothos')
    home(pothos())
    click('Add plant')

    await screen.findByRole('heading', { name: 'When was it last watered?' })
    expect(posts[0]?.body).toMatchObject({ species: 'Epipremnum aureum', guide: 'golden-pothos' })
    expect(screen.getByLabelText('Last watered')).toHaveValue('')
    type('Last watered', '2026-01-02')
    const added = data['saved']
    data['saved'] = []
    click('Save day')
    await screen.findByRole('heading', { name: 'When is it winter?' })
    expect(posts[1]).toEqual({
      path: '/api/care',
      body: { to: [{ kind: 'CONTAINER', containerId: 'a' }], kinds: ['WATER'], on: '2026-01-02' },
    })
    click('Skip')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('status')).toHaveTextContent(/added/i)

    // Skipped once, so the next plant only gets the first question.
    data['saved'] = added
    click('Add')
    click('A plant')
    type('Species', 'Epipremnum aureum')
    type('Where', 'a')
    click('Add plant')
    await screen.findByRole('heading', { name: 'When was it last watered?' })
    click('Skip')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(posts).toHaveLength(3)
  })

  it('asks for the day it was last watered where the date is missing', async () => {
    home(pothos())
    render(<App />)
    await openSheet()
    click('Say when it was last watered')
    expect(await screen.findByLabelText('Watered')).toBeChecked()
    // Never today by habit.
    expect(screen.getByLabelText('Day it was last done')).toHaveValue('')
    click('Cancel')
    await screen.findByRole('button', { name: 'Say when it was last watered' })
    click('Say when it was last watered')
    type('Day it was last done', '2026-01-02')
    data['saved'] = []
    click('Save care')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({
      path: '/api/care',
      body: { to: [{ kind: 'CONTAINER', containerId: 'a' }], kinds: ['WATER'], on: '2026-01-02' },
    })
  })

  it('says which pot facts would make a date closer, and opens the pot at the first', async () => {
    home(pothos())
    const some = { ...(data['/api/containers'] as Container[])[0]!, diameterMm: 152, material: 'PLASTIC' as const }
    data['/api/containers'] = [some]
    render(<App />)
    await openSheet()
    click('Closer dates Add soil and light')
    expect(screen.getByRole('heading', { name: 'Edit Desk pot' })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Nearest window faces/)).toHaveFocus()
    click('Cancel')
    expect(await screen.findByRole('button', { name: /^Closer dates/ })).toBeInTheDocument()
  })

  it('leaves that out when the answer would change nothing', async () => {
    home(pothos({ follows: { WATER: 'OWN', FERTILIZE: 'GUIDE', CHANGE_WATER: null } }))
    render(<App />)
    await openSheet()
    expect(screen.queryByRole('button', { name: /^Closer dates/ })).not.toBeInTheDocument()
  })

  it('says what to check first, whose estimate it is, and where it came from', async () => {
    home(
      pothos({
        next: {
          water: {
            on: '2026-01-15',
            last: '2026-01-01',
            plantId: '1',
            postponed: null,
            uncounted: [],
            usual: null,
            numbers: { days: 10, winterDays: 14, pausesInWinter: false },
            season: 'WINTER',
            paused: false,
            winterNow: false,
          },
          fertilizer: { on: null, why: 'PAUSED' },
          pole: null,
        },
      }),
    )
    render(<App />)
    expect(await screen.findByText(/Ready for water$/)).toBeInTheDocument()
    const sheet = await openSheet()
    expect(
      await sheet.findByText('Ready for water if the soil is dry on top'),
    ).toBeInTheDocument()
    expect(
      await sheet.findByText(
        `14 days after ${nearDay('2026-01-01')}: Potluck's estimate for golden pothos in winter.`,
      ),
    ).toBeInTheDocument()
    click(/^Care guide/)
    await screen.findByRole('heading', { name: 'Care guide: Golden pothos' })
    expect(screen.getByText('About every 14 days in winter')).toBeInTheDocument()
    expect(screen.getAllByText(/^Potluck's estimate, based on /)).toHaveLength(2)
    expect(screen.getByText(/monthly in winter/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'University of Wisconsin' })).toHaveAttribute(
      'href',
      expect.stringContaining('hort.extension.wisc.edu'),
    )
  })

  /** A plant on its own, in the ground or in water. */
  function alone(kind: 'GROUND' | 'WATER', more: Partial<Plant>) {
    const none = { WATER: null, FERTILIZE: null, CHANGE_WATER: null }
    const why = kind === 'GROUND' ? ('OUTDOORS' as const) : ('NO_NUMBER' as const)
    const one: Plant = {
      ...pothos({ nickname: 'Sunny', schedule: none, follows: none, ...more }),
      next: {
        water: { on: null, why },
        fertilizer: kind === 'GROUND' ? { on: null, why } : null,
        pole: null,
      },
    }
    one.placement = { ...one.placement!, kind, container: null, location: null }
    data['/api/containers'] = []
    data['/api/plants'] = [one]
    data['/api/plants/1'] = { ...one, photos: [], history: [], care: [] }
  }
  const row = (words: string) =>
    screen
      .getByRole('heading', { name: (name) => name.replaceAll('\u00a0', ' ') === words })
      .closest('details')!

  it('says where a plant does well and whether it can hurt anyone', async () => {
    home(pothos())
    render(<App />)
    await openSheet()
    click(/^Care guide/)
    await screen.findByRole('heading', { name: 'Care guide: Golden pothos' })
    // Each answer shows before anything is opened.
    expect(row('Light Bright, but no direct sun')).not.toHaveAttribute('open')
    expect(row('Warmth Above 55 °F (13 °C)')).toHaveTextContent('Likes 65 to 80 °F (18 to 27 °C)')
    expect(row('Humidity Average')).toBeInTheDocument()
    expect(row('For people Harmful if eaten')).toBeInTheDocument()
    expect(row('For cats and dogs Harmful if eaten')).toHaveTextContent('Penn State')
    expect(row('Watering About every 10 days, 14 in winter')).not.toHaveAttribute('open')
    expect(row('Fertilizer Every 60 days, none in winter')).toBeInTheDocument()
  })

  it.each([
    ['Nephrolepis exaltata', 'Listed as non-toxic'],
    // Someone may pick the closest guide for another kind, which could still be toxic.
    ['Asparagus setaceus', 'Unknown if harmful'],
    [null, 'Listed as non-toxic'],
  ])('only calls a plant non-toxic when its own kind is listed: %s', async (species, words) => {
    home(pothos({ species, guide: 'boston-fern' }))
    render(<App />)
    await openSheet()
    click(/^Care guide/)
    const pets = await screen.findByRole('heading', { name: `For cats and dogs ${words}` })
    if (words.startsWith('Unknown')) {
      expect(pets.closest('details')).toHaveTextContent(
        "Boston fern is listed as non-toxic, but this one is Asparagus setaceus. Treat it as harmful until you've checked.",
      )
      expect(screen.getByRole('link', { name: /ASPCA/, hidden: true })).toBeInTheDocument()
    }
  })

  it('sorts every plant by who it can harm, and never calls an unknown one safe', async () => {
    data['/api/plants'] = [
      { ...pothos(), placement: plant('1', '', null).placement },
      plant('2', 'Mystery', null),
      { ...plant('3', 'Frond', null), species: 'Nephrolepis exaltata', guide: 'boston-fern' },
      { ...plant('4', 'Webs', null), species: 'Chlorophytum comosum', guide: 'spider-plant' },
    ]
    data['/api/plants/4'] = { ...plant('4', 'Webs', null), photos: [], history: [], care: [] }
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Which plants are harmful' }))
    expect(screen.getByRole('button', { name: 'Cats and dogs' })).toHaveAttribute('aria-pressed', 'true')
    expect(row('Harmful if eaten 1 plant')).toHaveTextContent(/Goldie.*Epipremnum aureum.*From Penn State/)
    expect(row('Unknown if harmful 2 plants')).toHaveTextContent('Mystery')
    expect(row('Listed as non-toxic 1 plant')).toHaveTextContent('Frond')

    click('People')
    expect(row('Unknown if harmful 1 plant')).toHaveTextContent('Mystery')
    expect(row('Listed as non-toxic 2 plants')).toHaveTextContent('Webs')

    // A plant leads back to the same list.
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Webs', hidden: true }))
    expect(screen.getByRole('heading', { name: /^Safety/ })).toHaveTextContent(
      'Safety Cats and dogs: unknown if harmful People: listed as non-toxic',
    )
    click('Back')
    expect(screen.getByRole('button', { name: 'People' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('says when to water a garden plant, without days', async () => {
    alone('GROUND', { species: 'Hosta sieboldiana', guide: 'hosta' })
    render(<App />)
    await openDetails('Sunny')
    expect(
      screen.getByText(/^No dates outdoors yet.* Water in dry spells, to keep the soil damp 6 inches down\.$/),
    ).toBeInTheDocument()
    expect(screen.queryByText('Schedule')).not.toBeInTheDocument()
    click(/^Care guide/)
    await screen.findByRole('heading', { name: 'Care guide: Hosta' })
    expect(row('Winter cold Down to \u221240 °F (\u221240 °C)')).toBeInTheDocument()
    expect(row('For people Unknown if harmful')).toHaveTextContent("Treat it as harmful until you've checked.")
    expect(row('Fertilizer Once in spring, as the leaves come up')).toBeInTheDocument()
    expect(screen.queryByText(/^About every/)).not.toBeInTheDocument()
  })

  it("leaves out advice for soil when a plant is in water", async () => {
    alone('WATER', {})
    render(<App />)
    await openDetails('Sunny')
    click(/^Care guide/)
    await screen.findByRole('heading', { name: 'For people Harmful if eaten' })
    expect(screen.getByText(/advice is for soil, so it isn't used here/)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /^Watering/ })).not.toBeInTheDocument()
  })

  it('lets each job follow the guide, use their own number or have no date', async () => {
    home(pothos())
    render(<App />)
    await openSheet()
    fireEvent.click(await screen.findByRole('button', { name: 'Change schedule for Goldie' }))
    expect(screen.queryByLabelText('Days between waterings')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/^Watering dates/), { target: { value: 'OWN' } })
    // Their own number starts from the guide's.
    expect(screen.getByLabelText(/^Days between waterings$/)).toHaveValue(10)
    type('Days between waterings', '8')
    fireEvent.change(screen.getByLabelText('Watering in winter'), { target: { value: 'SAME' } })
    fireEvent.change(screen.getByLabelText(/^Fertilizer dates/), { target: { value: 'OFF' } })
    click('Save schedule')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]?.body).toEqual({
      WATER: { days: 8, winterDays: null, pausesInWinter: false },
      FERTILIZE: 'OFF',
    })
  })

  it("says why it isn't the guide's day, and how sure that is", async () => {
    const small = { ...pot('a', 'Small pot'), diameterMm: 102, material: 'TERRACOTTA' as const }
    const day = (ago: number) =>
      new Date(Date.parse(today()) - ago * 86_400_000).toISOString().slice(0, 10)
    const water: Due = {
      on: day(-5),
      last: day(4),
      plantId: '1',
      postponed: null,
      uncounted: [],
      usual: day(-10),
      numbers: { days: 6, winterDays: 9, pausesInWinter: false },
      season: 'WINTER',
      paused: false,
      winterNow: true,
    }
    const next = { water, fertilizer: { on: null, why: 'NOT_WANTED' as const }, pole: null }
    const ivy = plant('1', 'Ivy', small)
    data['/api/containers'] = [{ ...small, plants: [ivy], next }]
    data['/api/plants'] = [
      {
        ...ivy,
        placement: { ...ivy.placement!, container: { ...summary, ...small } },
        guide: 'golden-pothos',
        schedule: { WATER: water.numbers, FERTILIZE: null, CHANGE_WATER: null },
        follows: { WATER: 'GUIDE', FERTILIZE: 'OFF', CHANGE_WATER: null },
        fit: {
          usual: { days: 10, winterDays: 14, pausesInWinter: false },
          by: [
            { rule: 'SIZE_SMALL', times: 0.8 },
            { rule: 'TERRACOTTA', times: 0.8 },
          ],
          limited: false,
          learned: 0,
        },
        next,
      },
    ]
    data['/api/plants/1'] = { ...(data['/api/plants'] as Plant[])[0], history: [], care: [] }
    data['/api/containers/a'] = { ...small, plants: [ivy], next, history: [], care: [] }
    render(<App />)
    await openDetails('Ivy', 'Small pot')
    expect(
      screen.getByText(
        `9 days after ${nearDay(day(4))}: Potluck's estimate for golden pothos in winter. Usually 14 days. Sooner for its 4-inch pot and terracotta.`,
      ),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Care guide/ }))
    expect(screen.getByText('About every 6 days, 9 in winter').closest('details')).toHaveTextContent(/^In its pot and spot/)
    expect(screen.getByText('Terracotta').closest('li')).toHaveTextContent('Terracotta 20% sooner')
    expect(screen.getByText('For a closer date, edit the pot and add its soil and light.')).toBeInTheDocument()
  })

  it("records a pot's light, and forgets it when the pot changes rooms", async () => {
    const room = (id: string, name: string) => ({ id, name, environment: 'INDOOR' as const })
    const den = room('d', 'Den')
    data['/api/locations'] = [den, room('h', 'Hall'), { ...room('g', 'Garden'), environment: 'OUTDOOR' }]
    const lit = {
      ...pot('a', 'Blue'),
      location: den,
      light: { window: 'EAST', distance: 'NEAR', growLightHours: null },
    }
    data['/api/containers'] = [lit]
    data['/api/containers/a'] = { ...lit, history: [], care: [] }
    data['saved'] = data['/api/containers/a']
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Blue, empty' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    const faces = () => screen.getByLabelText(/Nearest window faces/)
    expect(faces()).toHaveValue('EAST')
    expect(screen.getByLabelText('Distance from the window')).toHaveValue('NEAR')

    const location = screen.getByLabelText(/^Location/)
    fireEvent.change(location, { target: { value: 'g' } })
    expect(screen.queryByLabelText(/Nearest window faces/)).not.toBeInTheDocument()
    fireEvent.change(location, { target: { value: 'h' } })
    expect(faces()).toHaveValue('')
    expect(screen.getByText(/The light was for its old spot/)).toBeInTheDocument()
    fireEvent.change(faces(), { target: { value: 'SOUTH' } })
    expect(screen.getByText(/North and south count only once/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Distance from the window'), { target: { value: 'BESIDE' } })
    fireEvent.click(screen.getByLabelText('Has a grow light'))
    fireEvent.change(screen.getByLabelText(/Hours a day/), { target: { value: '8' } })
    fireEvent.change(screen.getByLabelText(/^Soil \(/), { target: { value: 'CHUNKY' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]?.body).toMatchObject({
      locationId: 'h',
      soilMix: 'CHUNKY',
      light: { window: 'SOUTH', distance: 'BESIDE', growLightHours: 8 },
    })
  })

  it('keeps the soil choice in view, and says a note about soil does not count', async () => {
    const noted = { ...pot('a', 'Blue'), soil: 'Bark and perlite' }
    data['/api/containers'] = [noted]
    data['/api/containers/a'] = { ...noted, history: [], care: [] }
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Blue, empty' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    const soil = screen.getByLabelText(/^Soil \(/)
    expect(soil.closest('details')).toBeNull()
    expect(soil).toHaveAccessibleDescription(/The soil note says “Bark and perlite”/)
    fireEvent.change(soil, { target: { value: 'CHUNKY' } })
    expect(soil).toHaveAccessibleDescription(/can move watering dates/)
    expect(screen.getByLabelText(/^Soil notes/)).toHaveAccessibleDescription(
      "Only a note. It doesn't change watering dates.",
    )
  })

  it('only says it needs it first when another plant has a date to compare', async () => {
    const next = {
      water: {
        on: '2026-01-15',
        last: '2026-01-01',
        plantId: '1',
        postponed: null,
        uncounted: [],
        usual: null,
        numbers: { days: 10, winterDays: 14, pausesInWinter: false },
        season: 'WINTER' as const,
        paused: false,
        winterNow: true,
      },
      fertilizer: { on: null, why: 'NOT_WANTED' as const },
      pole: null,
    }
    home(pothos({ next }))
    const fern: Plant = {
      ...plant('2', 'Fern', desk),
      follows: { WATER: 'OFF', FERTILIZE: 'OFF', CHANGE_WATER: null },
      next,
    }
    data['/api/plants'] = [pothos({ next }), { ...fern, guide: 'boston-fern' }]
    render(<App />)
    const sheet = await openSheet()
    expect(await sheet.findByText(/This is for Goldie\.$/)).toBeInTheDocument()
    expect(sheet.queryByText(/needs it first/)).not.toBeInTheDocument()
    // None of Fern's numbers are the guide's.
    click('Fern')
    click(/^Care guide/)
    expect(screen.getByText(/You chose no watering date and no fertilizer date/)).toBeInTheDocument()
  })

  it('never asks about winter for a plant in water', async () => {
    const cutting = {
      ...pothos(),
      placement: plant('1', '', null).placement,
      next: { water: { on: null, why: 'NO_NUMBER' as const }, fertilizer: null, pole: null },
    }
    data['/api/plants'] = [cutting]
    data['/api/plants/1'] = data['saved'] = { ...cutting, photos: [], history: [], care: [] }
    render(<App />)
    await openDetails('Goldie')
    fireEvent.click(await screen.findByRole('button', { name: 'Set schedule for Goldie' }))
    expect(screen.queryByRole('button', { name: "Set when it's winter" })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/^Days between water changes/), { target: { value: '7' } })
    click('Save schedule')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('status')).toHaveTextContent('Schedule saved for Goldie.')
  })

  it('changes nothing for a plant without a guide until someone picks one', async () => {
    const own = { days: 5, winterDays: null, pausesInWinter: false }
    home(
      pothos({
        guide: null,
        photo: null,
        photoMonths: null,
        schedule: { WATER: own, FERTILIZE: null, CHANGE_WATER: null },
        follows: { WATER: 'OWN', FERTILIZE: null, CHANGE_WATER: null },
      }),
    )
    render(<App />)
    await openSheet()
    fireEvent.click(await screen.findByRole('button', { name: /^Care guide/ }))
    expect(screen.getByRole('combobox', { name: /^Care guide/ })).toHaveValue('golden-pothos')
    expect(screen.getByText(/Water about every 10 days/)).toBeInTheDocument()
    expect(screen.getByText('Your own watering choice stays as it is.')).toBeInTheDocument()
    expect(posts).toEqual([])
    click('Use this guide')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toEqual({
      method: 'PATCH',
      path: '/api/plants/1',
      body: { guide: 'golden-pothos' },
    })
  })

  it('never keeps the old guide for a species it does not know', async () => {
    data['/api/plants'] = [{ ...pothos(), placement: plant('1', '', null).placement }]
    data['/api/plants/1'] = { ...pothos(), photos: [], history: [], care: [] }
    data['saved'] = data['/api/plants/1']
    render(<App />)
    await openDetails('Goldie')
    fireEvent.click(await screen.findByRole('button', { name: /^Edit/ }))
    type('Nickname', 'Goldilocks')
    expect(screen.getByLabelText(/^Care guide/)).toHaveValue('golden-pothos')
    type('Species', 'Epipremnum pinnatum')
    expect(screen.getByLabelText(/^Care guide/)).toHaveValue('')
    expect(screen.getByText('It used the guide for golden pothos.')).toBeInTheDocument()
    type('Species', 'Ficus lyrata')
    expect(screen.getByLabelText(/^Care guide/)).toHaveValue('fiddle-leaf-fig')
  })
})
