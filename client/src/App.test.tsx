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
let posts: { path: string; body: unknown }[]
let refuse: { error: string; field?: string } | undefined

beforeEach(() => {
  data = { '/api/locations': [], '/api/containers': [], '/api/plants': [] }
  posts = []
  refuse = undefined
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      if (!init) return Response.json(data[path])
      posts.push({ path, body: JSON.parse(String(init.body)) })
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
    expect(names('button')).toContain('History of Basil (pot)')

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
