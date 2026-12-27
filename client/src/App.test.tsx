import type { Container, Plant } from '@potluck/shared'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'

const summary = { type: 'POT', material: null, diameterMm: null, location: null } as const
const pot = (id: string, name: string, plants: Container['plants'] = []): Container => ({
  ...summary,
  id,
  name,
  heightMm: null,
  hasDrainage: null,
  soil: null,
  hasMossPole: false,
  plants,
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
    endedOn: null,
  },
})

let data: Record<string, unknown>
let posts: { path: string; body: unknown; method?: string }[]
let refuse: { error: string; field?: string } | undefined

beforeEach(() => {
  data = { '/api/locations': [], '/api/containers': [], '/api/plants': [] }
  posts = []
  refuse = undefined
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      if (!init) return Response.json(data[path])
      const body: unknown = init.body ? JSON.parse(String(init.body)) : undefined
      posts.push({ path, body, ...(init.method !== 'POST' && { method: init.method }) })
      if (refuse) return Response.json(refuse, { status: 409 })
      return Response.json(data['saved'], { status: 201 })
    }),
  )
})

function sharedPot() {
  const long = pot('a', 'Long pot')
  data['/api/containers'] = [long, pot('b', 'Big pot')]
  data['/api/plants'] = [plant('1', 'Ivy', long), plant('2', 'Fern', long), plant('3', 'Cutting', null)]
  data['saved'] = { ...plant('1', 'Ivy', long), history: [] }
}

describe('App', () => {
  it('says what to do first when there is nothing', async () => {
    render(<App />)
    expect(await screen.findByText(/Add a pot first/)).toBeInTheDocument()
  })

  it('shows plants together in a shared pot, and plants with no pot apart', async () => {
    sharedPot()
    render(<App />)
    const pots = await screen.findByRole('region', { name: 'Pots' })
    const long = within(pots).getByRole('heading', { name: 'Long pot' }).closest('li')!
    expect(within(long).getByText('Ivy')).toBeInTheDocument()
    expect(within(long).getByText('Fern')).toBeInTheDocument()
    const potless = screen.getByRole('region', { name: 'Not in a pot' })
    expect(within(potless).getByText('Cutting')).toBeInTheDocument()
  })

  it('moves a plant to another pot', async () => {
    sharedPot()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Move Ivy' }))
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
    fireEvent.click(await screen.findByRole('button', { name: 'Move Ivy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Move plant' }))
    expect(posts).toEqual([]) // Nowhere chosen yet.
    fireEvent.change(screen.getByLabelText('Where'), { target: { value: 'b' } })
    fireEvent.click(screen.getByRole('button', { name: 'Move plant' }))
    const day = screen.getByLabelText('Moved on')
    await waitFor(() => expect(day).toBeInvalid())
    expect(day).toHaveAccessibleDescription(refuse.error)
    expect(day).toHaveFocus()
    expect(screen.getByLabelText('Where')).toBeInTheDocument()
  })

  it('shows a problem that belongs to no field above the buttons', async () => {
    sharedPot()
    refuse = { error: "That plant doesn't exist." }
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Move Ivy' }))
    fireEvent.change(screen.getByLabelText('Where'), { target: { value: 'b' } })
    fireEvent.click(screen.getByRole('button', { name: 'Move plant' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(refuse.error)
  })

  it('says what was saved and moves to it', async () => {
    sharedPot()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Move Ivy' }))
    fireEvent.change(screen.getByLabelText('Where'), { target: { value: 'b' } })
    const big = pot('b', 'Big pot')
    data['saved'] = { ...plant('1', 'Ivy', big), history: [] }
    data['/api/plants'] = [plant('1', 'Ivy', big)]
    fireEvent.click(screen.getByRole('button', { name: 'Move plant' }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Ivy moved to Big pot.'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Ivy')).toHaveFocus()
    expect(screen.getByText('Ivy').closest('li')).toHaveClass('just-saved')
  })

  it('still says it saved, and returns to the button, when the list cannot refresh', async () => {
    sharedPot()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add a pot' }))
    data['saved'] = { ...pot('new', 'Blue pot'), history: [] }
    data['/api/plants'] = 'broken'
    fireEvent.click(screen.getByRole('button', { name: 'Add pot' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Blue pot added.'))
    expect(screen.getByRole('alert')).toHaveTextContent("Can't refresh")
    expect(screen.getByRole('button', { name: 'Add a pot' })).toHaveFocus()
  })

  it('goes back to the button that opened it', async () => {
    sharedPot()
    render(<App />)
    const button = await screen.findByRole('button', { name: 'Move Fern' })
    fireEvent.click(button)
    expect(screen.getByRole('heading', { name: 'Move Fern' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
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
    await screen.findByRole('heading', { name: 'Pot with Basil' })

    const names = (role: string) =>
      screen.getAllByRole(role).map((el) => el.getAttribute('aria-label') ?? el.textContent)
    expect(new Set(names('button')).size).toBe(names('button').length)
    expect(new Set(names('heading')).size).toBe(names('heading').length)
    expect(names('button')).toContain('Details of Basil (pot)')

    fireEvent.click(screen.getByRole('button', { name: 'Move Basil' }))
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
    data['saved'] = { ...blue, history: [] }
    data['/api/containers'] = [blue]
    click('Add pot')

    expect(await screen.findByRole('heading', { name: 'Blue pot added' })).toHaveFocus()
    click('Add a plant to it')
    expect(screen.getByLabelText('Where')).toHaveValue('new')
    click('Cancel')
    click('Add a plant to it')
    type('Nickname', 'Ivy')
    data['saved'] = { ...plant('1', 'Ivy', blue), history: [] }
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
    expect(document.getElementById('1')).toHaveFocus()
  })

  it('shows the new pot after Done', async () => {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add a pot' }))
    data['saved'] = { ...pot('new', 'Blue pot'), history: [] }
    data['/api/containers'] = [pot('new', 'Blue pot')]
    click('Add pot')
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }))
    expect(screen.getByRole('status')).toHaveTextContent('Blue pot added.')
    expect(screen.getByRole('heading', { name: 'Blue pot' })).toHaveFocus()
  })

  it('adds a plant to a pot from its card, and then just closes', async () => {
    data['/api/containers'] = [pot('b', 'Big pot')]
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Add a plant to Big pot' }))
    expect(screen.getByLabelText('Where')).toHaveValue('b')
    type('Nickname', 'Ivy')
    data['saved'] = { ...plant('1', 'Ivy', pot('b', 'Big pot')), history: [] }
    data['/api/plants'] = [plant('1', 'Ivy', pot('b', 'Big pot'))]
    click('Add plant')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Ivy added'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('takes centimetres, and remembers them', async () => {
    data['/api/containers'] = [{ ...pot('b', 'Big pot'), diameterMm: 152 }]
    data['/api/containers/b'] = { ...pot('b', 'Big pot'), diameterMm: 152, history: [] }
    render(<App />)
    expect(await screen.findByText('6-inch pot')).toBeInTheDocument()
    click('Add a pot')
    type(/^Width/, '20')
    type('Unit', 'cm')
    expect(screen.getByLabelText(/^Width/)).toHaveValue(20)
    data['saved'] = { ...pot('new', 'Blue pot'), history: [] }
    click('Add pot')
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }))
    expect(posts[0]?.body).toMatchObject({ diameterMm: 200 })
    expect(screen.getByText('15.2 cm pot')).toBeInTheDocument()

    // Switching the unit converts a saved size, and doesn't change it.
    click('Details of Big pot')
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

  async function details(name: string) {
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: `Details of ${name}` }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove' })).toBeEnabled())
  }

  function movedOnce() {
    sharedPot()
    const ivy = plant('1', 'Ivy', pot('a', 'Long pot'))
    const history = [
      { ...ivy.placement!, id: 's2', startedOn: '2026-03-01' },
      { ...plant('1', 'Ivy', pot('b', 'Big pot')).placement!, id: 's1', endedOn: '2026-03-01' },
    ]
    data['/api/plants/1'] = data['saved'] = { ...ivy, history }
  }

  it('edits a pot without changing what was not touched', async () => {
    const long = { ...pot('a', 'Long pot'), diameterMm: 131, hasDrainage: false, soil: 'Mix' }
    data['/api/containers'] = [long]
    data['/api/containers/a'] = { ...long, history: [] }
    data['saved'] = { ...long, name: 'Tall pot', history: [] }
    await details('Long pot')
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
          hasMossPole: false,
          locationId: null,
        },
      },
    ])
  })

  it('edits a plant, and goes back to its details on Cancel', async () => {
    movedOnce()
    await details('Ivy')
    click('Edit')
    click('Cancel')
    expect(await screen.findByRole('heading', { name: 'History' })).toBeInTheDocument()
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
    await details('Ivy')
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
    await details('Ivy')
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
    await details('Ivy')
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
    expect(screen.getByRole('heading', { name: 'Long pot' })).toHaveFocus()
  })

  it('removes an unused pot, and explains when a used one has to stay', async () => {
    sharedPot()
    data['/api/containers/a'] = {
      ...pot('a', 'Long pot'),
      history: [
        { id: 's', plant: plant('1', 'Ivy', null), startedOn: '2026-01-01', endedOn: null },
      ],
    }
    data['/api/containers/b'] = { ...pot('b', 'Big pot'), history: [] }
    await details('Long pot')
    click('Remove')
    expect(screen.getByRole('dialog')).toHaveTextContent('Ivy has lived in it')
    expect(screen.queryByRole('button', { name: 'Remove pot' })).not.toBeInTheDocument()
    click('Back')
    click('Close')

    click('Details of Big pot')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Remove' })).toBeEnabled())
    click('Remove')
    data['saved'] = { id: 'b' }
    data['/api/containers'] = [pot('a', 'Long pot')]
    click('Remove pot')
    await said('Big pot removed.')
    expect(posts).toEqual([{ method: 'DELETE', path: '/api/containers/b', body: undefined }])
    expect(screen.getByRole('heading', { name: 'Long pot' })).toHaveFocus()
  })

  it('goes to the top after removing the last pot', async () => {
    data['/api/containers'] = [pot('b', 'Big pot')]
    data['/api/containers/b'] = { ...pot('b', 'Big pot'), history: [] }
    await details('Big pot')
    click('Remove')
    data['saved'] = { id: 'b' }
    data['/api/containers'] = []
    click('Remove pot')
    await said('Big pot removed.')
    expect(screen.getByRole('heading', { name: 'Potluck' })).toHaveFocus()
  })
})
