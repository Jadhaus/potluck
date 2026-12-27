import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'

function answerWith(body: unknown, status = 200) {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status })))
}

describe('App', () => {
  it('shows when everything is connected', async () => {
    answerWith({ status: 'ok', database: 'connected' })
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Potluck' })).toBeInTheDocument()
    expect(await screen.findByText('The server and database are connected.')).toBeInTheDocument()
  })

  it('shows when only the database is down', async () => {
    answerWith({ status: 'error', database: 'unavailable' }, 503)
    render(<App />)
    expect(await screen.findByText(/can't reach the database/)).toBeInTheDocument()
  })

  it('shows when the server is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    render(<App />)
    expect(await screen.findByText("Can't reach the server.")).toBeInTheDocument()
  })

  it('connects by itself once the server is ready', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    render(<App />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(screen.getByText("Can't reach the server.")).toBeInTheDocument()

    answerWith({ status: 'ok', database: 'connected' })
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(screen.getByText('The server and database are connected.')).toBeInTheDocument()
  })
})
