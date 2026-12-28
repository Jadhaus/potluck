import type { Photo, Plant } from '@potluck/shared'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { needsPhoto } from './photos'
import { dayWords, today } from './words'

const photo = (id: string, on: string): Photo => ({ id, on, width: 30, height: 40 })
let ivy: Plant
let photos: Photo[]
let sent: { path: string; method: string; body: unknown }[]
let refuse: string | undefined

beforeEach(() => {
  window.location.hash = '#plants'
  photos = [photo('c', '2026-12-01'), photo('b', '2026-06-01'), photo('a', '2026-01-01')]
  ivy = {
    id: '1',
    nickname: 'Ivy',
    species: null,
    placement: null,
    lastWatering: null,
    guide: null,
    photo: photos[0]!,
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
  }
  sent = []
  refuse = undefined
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, { method, body }: RequestInit) => {
      if (method === 'GET') {
        if (path === '/api/plants') return Response.json([ivy])
        if (path === '/api/plants/1') return Response.json({ ...ivy, photos, history: [], care: [] })
        return Response.json(path === '/api/season' || path === '/api/trip' ? null : [])
      }
      sent.push({ path, method: method!, body: typeof body === 'string' ? JSON.parse(body) : body })
      if (refuse) return Response.json({ error: refuse }, { status: 400 })
      if (method === 'DELETE') {
        photos = photos.filter(({ id }) => !path.endsWith(id))
        return Response.json({ id: 'gone' })
      }
      if (path.startsWith('/api/plants/1/photos')) {
        const added = photo('new', '2026-03-05')
        photos = [photos[0]!, photos[1]!, added, photos[2]!]
        return Response.json(added, { status: 201 })
      }
      if (path === '/api/plants/1') {
        ivy = { ...ivy, ...(JSON.parse(String(body)) as Partial<Plant>) }
        return Response.json({ ...ivy, photos, history: [], care: [] })
      }
      return Response.json(photos[0])
    }),
  )
})
afterEach(() => vi.useRealTimers())

async function openDetails() {
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Ivy' }))
}
const openPhoto = async (on: string) => {
  await openDetails()
  fireEvent.click(await screen.findByRole('button', { name: `Photo from ${dayWords(on)}` }))
  await screen.findByRole('img', { name: `Ivy on ${dayWords(on)}` })
}
const large = () => within(screen.getByRole('figure')).getByRole('img')

describe('photos', () => {
  it('saves a photo as soon as it is picked, then shows it with its day', async () => {
    await openDetails()
    const file = new File(['x'], 'ivy.jpg', { type: 'image/jpeg' })
    fireEvent.change(await screen.findByLabelText('Take a photo'), { target: { files: [file] } })

    expect(await screen.findByText(`Taken ${dayWords('2026-03-05')}`)).toBeInTheDocument()
    expect(sent).toEqual([{ path: `/api/plants/1/photos?on=${today()}`, method: 'POST', body: file }])
    // Leaving goes back to the plant.
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('heading', { name: 'Ivy', level: 2 })).toBeInTheDocument()
  })

  it('says why a photo was not saved, and stays put', async () => {
    refuse = "Potluck can't read that file."
    await openDetails()
    fireEvent.change(await screen.findByLabelText('Choose a photo'), { target: { files: [new File(['x'], 'a.txt')] } })
    expect(await screen.findByRole('alert')).toHaveTextContent("Not saved. Potluck can't read that file.")
  })

  it('compares any two', async () => {
    await openPhoto('2026-06-01')
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }))
    const shown = () => screen.getAllByRole('img').map((img) => img.getAttribute('src'))
    expect(shown()).toEqual(['/api/photos/a', '/api/photos/b'])

    fireEvent.change(screen.getByLabelText('Left photo'), { target: { value: 'c' } })
    expect(shown()).toEqual(['/api/photos/c', '/api/photos/b'])
    // Back to the one that was open.
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    await waitFor(() => expect(large()).toHaveAttribute('src', '/api/photos/b'))
  })

  it('removes one after asking', async () => {
    await openPhoto('2026-06-01')
    fireEvent.click(screen.getByRole('button', { name: 'Edit this photo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove this photo' }))
    expect(sent).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
    await waitFor(() => expect(large()).toHaveAttribute('src', '/api/photos/c'))
    expect(sent).toMatchObject([{ path: '/api/photos/b', method: 'DELETE' }])
  })

  it('keeps the photo open while a reminder is set', async () => {
    await openPhoto('2026-06-01')
    fireEvent.change(screen.getByLabelText(/Remind me/), { target: { value: '3' } })
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(sent).toMatchObject([{ path: '/api/plants/1', body: { photoMonths: 3 } }])
    expect(screen.getByLabelText(/Remind me/)).toHaveValue('3')
    expect(large()).toHaveAttribute('src', '/api/photos/b')
  })

  it('suggests a new one on Today only when asked to, once it is time', () => {
    vi.useFakeTimers({ now: new Date(2026, 1, 28, 12) })
    const from = (on: string | null, photoMonths: number | null) =>
      needsPhoto({ ...ivy, photo: on ? photo('x', on) : null, photoMonths })
    expect(from('2020-01-01', null)).toBe(false)
    expect(from(null, 1)).toBe(true)
    expect(from('2026-01-31', 1)).toBe(true)
    expect(from('2026-02-01', 1)).toBe(false)
  })
})
