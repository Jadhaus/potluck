import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Account } from './Account'
import { Settings } from './Settings'

const kim = { id: 'k', name: 'Kim', email: 'kim@example.com' }
const phone = 'https://web.push.apple.com/phone'
const moved = 'https://web.push.apple.com/moved'
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone

let server: { at: string | null; devices: string[] }
let sent: { method: string; path: string; body: Record<string, unknown> }[]
/** What the browser holds, if anything. */
let address: string | undefined
let nextAddress: string
let answer: NotificationPermission

const subscription = () => ({
  endpoint: address!,
  toJSON: () => ({ endpoint: address, keys: { p256dh: 'p', auth: 'a' } }),
  unsubscribe: async () => {
    address = undefined
    return true
  },
})

beforeEach(() => {
  server = { at: null, devices: [] }
  sent = []
  address = undefined
  nextAddress = phone
  answer = 'granted'
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init: RequestInit) => {
      const body = init.body ? JSON.parse(init.body as string) : undefined
      if (init.method !== 'GET') sent.push({ method: init.method!, path, body })
      if (path === '/api/me') return Response.json(kim)
      if (path === '/api/people') return Response.json([kim])
      if (init.method === 'PUT') server = { at: body.at, devices: [body.device.endpoint] }
      if (init.method === 'DELETE') server.devices = []
      return Response.json({ publicKey: 'BPub', ...server })
    }),
  )
})

function browserWithPush() {
  const pushManager = {
    getSubscription: async () => (address ? subscription() : null),
    subscribe: async () => {
      address = nextAddress
      return subscription()
    },
  }
  const registration = { pushManager }
  vi.stubGlobal('PushManager', class {})
  vi.stubGlobal('Notification', { permission: 'granted', requestPermission: async () => answer })
  vi.stubGlobal(
    'navigator',
    Object.create(navigator, {
      userAgent: { value: 'Android' },
      serviceWorker: {
        value: {
          register: async () => registration,
          getRegistration: async () => registration,
          ready: Promise.resolve(registration),
        },
      },
    }),
  )
}

async function openReminder() {
  render(<Account><Settings everything={undefined} reload={async () => {}} /></Account>)
  fireEvent.click(await screen.findByRole('button', { name: 'Settings' }))
  fireEvent.click(await screen.findByRole('button', { name: /Daily reminder/ }))
}

describe('the daily reminder', () => {
  it('turns on at the time chosen, here', async () => {
    browserWithPush()
    await openReminder()
    fireEvent.change(await screen.findByLabelText('Time'), { target: { value: '18:30' } })
    fireEvent.click(screen.getByRole('button', { name: 'Turn on' }))
    expect(await screen.findByText(/You'll get a reminder at 6:30/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Daily reminder 6:30/ })).toBeInTheDocument()
    expect(sent).toEqual([
      {
        method: 'PUT',
        path: '/api/reminder',
        body: { at: '18:30', timeZone: zone, device: { endpoint: phone, keys: { p256dh: 'p', auth: 'a' } } },
      },
    ])
  })

  it('says how to unblock notifications, and saves nothing', async () => {
    browserWithPush()
    answer = 'denied'
    await openReminder()
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Notifications are blocked')
    expect(sent).toEqual([])
  })

  it('sends a test, and turns off on this device', async () => {
    browserWithPush()
    address = phone
    server = { at: '09:00', devices: [phone] }
    await openReminder()
    fireEvent.click(await screen.findByRole('button', { name: 'Send a test' }))
    expect(await screen.findByText(/Test sent/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Turn off on this device' }))
    expect(await screen.findByText('Reminders are off on this device.')).toBeInTheDocument()
    expect(sent.map(({ path, body }) => [path, body])).toEqual([
      ['/api/reminder/test', { endpoint: phone }],
      ['/api/reminder/device', { endpoint: phone }],
    ])
    expect(address).toBeUndefined()
  })

  it('explains the home screen on an iPhone, where a browser tab gets none', async () => {
    vi.stubGlobal('navigator', Object.create(navigator, { userAgent: { value: 'iPhone' } }))
    await openReminder()
    expect(await screen.findByText(/Add to Home Screen/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Turn on' })).not.toBeInTheDocument()
  })

  it("tells the server when the browser changed this device's address", async () => {
    browserWithPush()
    server = { at: '09:00', devices: [phone] }
    localStorage.setItem('potluck-reminder', JSON.stringify({ personId: 'k', endpoint: phone, timeZone: zone }))
    nextAddress = moved
    render(<Account><Settings everything={undefined} reload={async () => {}} /></Account>)
    await waitFor(() => expect(sent).toMatchObject([{ method: 'PUT', body: { at: '09:00', device: { endpoint: moved } } }]))
  })

  it('leaves a device alone where nobody turned it on', async () => {
    browserWithPush()
    server = { at: '09:00', devices: [moved] }
    render(<Account><Settings everything={undefined} reload={async () => {}} /></Account>)
    await screen.findByRole('button', { name: 'Settings' })
    expect(sent).toEqual([])
  })
})
