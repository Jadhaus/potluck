import type { Container, Plant } from '@potluck/shared'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { today } from './words'

const summary = { type: 'POT', material: null, diameterMm: null, location: null } as const
const pot = (id: string, name: string): Container => ({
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
  plants: [],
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
    endedOn: null,
    withClaude: false,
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
let posts: { path: string; body: unknown }[]

beforeEach(() => {
  const long = pot('longpot234', 'Long pot')
  data = {
    '/api/locations': [],
    '/api/containers': [long, pot('emptypt234', 'Old pot')],
    '/api/plants': [plant('1', 'Ivy', long), plant('2', 'Fern', long)],
    '/api/plants/past': [],
    '/api/season': null,
    '/api/soil-recipes': [],
    '/api/supplies': [],
    '/api/trip': null,
  }
  posts = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      if (init?.method === 'GET') return Response.json(data[path])
      posts.push({ path, body: JSON.parse(String(init?.body)) })
      return Response.json(data['saved'], { status: 201 })
    }),
  )
})

const scan = (id: string) => {
  window.history.replaceState(null, '', `/t/${id}`)
  render(<App />)
}

describe('scanning a tag', () => {
  it('opens the pot with all its plants, and logs nothing until asked', async () => {
    data['saved'] = []
    scan('longpot234')
    const sheet = await screen.findByRole('dialog', { name: 'Long pot' })
    expect(sheet).toHaveTextContent('Ivy and Fern')
    expect(posts).toEqual([])
    // Reloading later shouldn't bring it back.
    expect(window.location.pathname + window.location.hash).toBe('/#today')

    fireEvent.click(within(sheet).getByRole('button', { name: 'Water' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(posts).toEqual([
      {
        path: '/api/care',
        body: { to: [{ kind: 'CONTAINER', containerId: 'longpot234' }], kinds: ['WATER'], on: today() },
      },
    ])
  })

  it('links an empty pot to a plant that moves in', async () => {
    data['saved'] = { ...plant('2', 'Fern', null), photos: [], history: [], care: [] }
    scan('emptypt234')
    fireEvent.click(await screen.findByRole('button', { name: 'Move a plant here' }))
    fireEvent.change(screen.getByLabelText('Plant'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Move plant' }))
    await waitFor(() =>
      expect(posts).toEqual([
        {
          path: '/api/plants/2/moves',
          body: { to: { kind: 'CONTAINER', containerId: 'emptypt234' }, on: today() },
        },
      ]),
    )
  })

  it("says so when the pot isn't in Potluck", async () => {
    scan('gone')
    expect(await screen.findByRole('dialog', { name: "This tag's pot isn't here" })).toBeInTheDocument()
  })
})

describe('making tags', () => {
  it('prints only the ticked pots', async () => {
    const print = vi.fn()
    vi.stubGlobal('print', print)
    window.history.replaceState(null, '', '/#plants')
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Pot tags/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Old pot' }))
    fireEvent.click(screen.getByRole('button', { name: 'Print 1 tag' }))
    expect(print).toHaveBeenCalledOnce()
    expect(document.querySelector('.paper')).toHaveTextContent(/^Long pot$/)
  })

  it('writes the same link to a sticker, and says when NFC is off', async () => {
    const write = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('', 'NotReadableError'))
      .mockResolvedValueOnce(undefined)
    vi.stubGlobal('NDEFReader', class { write = write })
    window.history.replaceState(null, '', '/#plants')
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Long pot' }))
    fireEvent.click(screen.getByRole('button', { name: /^Tag/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Write a sticker' }))
    expect(await screen.findByText(/NFC is off/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Write a sticker' }))
    expect(await screen.findByText(/Sticker written/)).toBeInTheDocument()
    expect(write.mock.lastCall?.[0]).toEqual({
      records: [{ recordType: 'url', data: `${window.location.origin}/t/longpot234` }],
    })
  })
})
