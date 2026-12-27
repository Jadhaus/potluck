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
let refuse: string | undefined

beforeEach(() => {
  data = { '/api/locations': [], '/api/containers': [], '/api/plants': [] }
  posts = []
  refuse = undefined
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      if (!init) return Response.json(data[path])
      posts.push({ path, body: JSON.parse(String(init.body)) })
      if (refuse) return Response.json({ error: refuse }, { status: 409 })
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

  it('keeps the form open and shows why a move was refused', async () => {
    sharedPot()
    refuse = "The move can't be before the plant's last move."
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Move Ivy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Move plant' }))
    expect(posts).toEqual([]) // Nowhere chosen yet.
    fireEvent.change(screen.getByLabelText('Where'), { target: { value: 'b' } })
    fireEvent.click(screen.getByRole('button', { name: 'Move plant' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(refuse)
    expect(screen.getByLabelText('Where')).toBeInTheDocument()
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
