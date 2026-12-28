import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Account } from './Account'
import { api } from './api'
import { Settings } from './Settings'

const kim = { id: 'k', name: 'Kim', email: 'kim@example.com' }
const sam = { id: 's', name: 'Sam', email: 'sam@example.com' }

let answers: Record<string, () => Response>
let sent: { path: string; method?: string; body?: string }[]

beforeEach(() => {
  sent = []
  answers = {
    'GET /api/me': () => Response.json(kim),
    'GET /api/people': () => Response.json([kim, sam]),
    'GET /api/me/claude': () => Response.json(null),
    'GET /api/reminder': () => Response.json({ publicKey: 'BPub', at: null, devices: [] }),
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit) => {
      if (init.method !== 'GET') sent.push({ path, method: init.method, body: init.body as string })
      return answers[`${init.method} ${path}`]!()
    }),
  )
})

const show = () => render(
    <Account>
      The plants
      <Settings everything={undefined} reload={async () => {}} />
    </Account>,
  )
async function openSettings() {
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
  return screen.findByRole('button', { name: 'People You and Sam' })
}
const openPeople = async () => fireEvent.click(await openSettings())

describe('Account', () => {
  it('shows only the app when there is no sign-in', async () => {
    answers['GET /api/me'] = () => Response.json(null)
    show()
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(screen.getByText('The plants')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('says why when someone is not on the list, in place of the app', async () => {
    const error = "x@example.com isn't on this home's list."
    answers['GET /api/me'] = () => Response.json({ error }, { status: 403 })
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent(error)
    expect(screen.queryByText('The plants')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Sign out/ })).toHaveAttribute('href', '/cdn-cgi/access/logout')
  })

  it("offers to sign in again when the login's own answer isn't JSON, and keeps the app", async () => {
    show()
    await screen.findByRole('button', { name: 'Settings' })
    answers['GET /api/plants/1'] = () => new Response('<html>', { status: 401 })
    await expect(api.plant('1')).rejects.toThrow('Your sign-in has ended')
    expect(await screen.findByRole('button', { name: 'Sign in again' })).toBeInTheDocument()
    expect(screen.getByText('The plants')).toBeInTheDocument()
  })

  it('lists people, and only offers to remove the others', async () => {
    await openPeople()
    const list = within(screen.getByRole('list'))
    expect(list.getByRole('button', { name: 'Remove Sam' })).toBeInTheDocument()
    expect(list.queryByRole('button', { name: 'Remove Kim' })).not.toBeInTheDocument()
  })

  it('invites someone and says what happens next', async () => {
    await openPeople()
    fireEvent.click(screen.getByRole('button', { name: 'Invite someone' }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ali' } })
    fireEvent.change(screen.getByLabelText('Email they sign in with'), { target: { value: 'ali@example.com' } })
    answers['POST /api/people'] = () =>
      Response.json({ id: 'a', name: 'Ali', email: 'ali@example.com' }, { status: 201 })
    fireEvent.click(screen.getByRole('button', { name: 'Invite' }))
    expect(await screen.findByText(/Ali can now use Potluck/)).toBeInTheDocument()
    expect(sent).toEqual([
      { path: '/api/people', method: 'POST', body: JSON.stringify({ name: 'Ali', email: 'ali@example.com' }) },
    ])
  })

  it('asks before removing someone', async () => {
    await openPeople()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Sam' }))
    expect(sent).toEqual([])
    answers['DELETE /api/people/s'] = () => Response.json({ id: 's' })
    fireEvent.click(screen.getByRole('button', { name: 'Remove Sam' }))
    expect(await screen.findByText(/Sam can't open Potluck any more/)).toBeInTheDocument()
    expect(sent).toMatchObject([{ path: '/api/people/s', method: 'DELETE' }])
  })

  describe('Your data', () => {
    async function openExport() {
      await openSettings()
      fireEvent.click(screen.getByRole('button', { name: /^Your data/ }))
    }

    it('downloads everything', async () => {
      const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.getAttribute('href')).toBe('/api/export')
        expect(this).toHaveAttribute('download')
      })
      await openExport()
      fireEvent.click(screen.getByRole('button', { name: 'Download' }))
      expect(await screen.findByText('Your download is starting.')).toBeInTheDocument()
      expect(clicked).toHaveBeenCalledOnce()
      clicked.mockRestore()
    })

    it('says so when the sign-in has ended, and downloads nothing', async () => {
      const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
      await openExport()
      answers['GET /api/me'] = () => new Response('<html>', { status: 401 })
      fireEvent.click(screen.getByRole('button', { name: 'Download' }))
      expect(await screen.findByText(/Your sign-in has ended. Reload/)).toBeInTheDocument()
      expect(clicked).not.toHaveBeenCalled()
      clicked.mockRestore()
    })
  })

  describe('Claude', () => {
    const url = 'https://claude.example.com/mcp'
    const settings = (access: string) => () => Response.json({ access, url })
    async function openClaude(access: string) {
      answers['GET /api/me/claude'] = settings(access)
      await openSettings()
      fireEvent.click(await screen.findByRole('button', { name: /^Claude/ }))
    }
    function choose(label: string, access: string) {
      answers['PATCH /api/me/claude'] = settings(access)
      fireEvent.click(screen.getByRole('radio', { name: label }))
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    }

    it("isn't mentioned on a Potluck without it", async () => {
      await openSettings()
      expect(screen.queryByRole('button', { name: /^Claude/ })).not.toBeInTheDocument()
    })

    it('says how to connect once it is turned on', async () => {
      await openClaude('OFF')
      expect(screen.getByRole('radio', { name: 'Off' })).toBeChecked()
      expect(screen.queryByRole('button', { name: 'How to connect Claude' })).not.toBeInTheDocument()
      choose('Look only', 'READ')
      expect(await screen.findByText(url)).toBeInTheDocument()
      expect(sent).toEqual([{ path: '/api/me/claude', method: 'PATCH', body: JSON.stringify({ access: 'READ' }) }])
      fireEvent.click(screen.getByRole('button', { name: 'Done' }))
      expect(await screen.findByRole('button', { name: 'Claude Look only' })).toBeInTheDocument()
    })

    it('can be turned off again', async () => {
      await openClaude('CHANGE')
      choose('Off', 'OFF')
      expect(await screen.findByText('Claude is off.')).toBeInTheDocument()
    })
  })
})
