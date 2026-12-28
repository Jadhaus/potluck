import type { Sit } from '@potluck/shared'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { SitPage } from './Sit'
import { today } from './words'

const inDays = (days: number) =>
  new Date(Date.parse(today()) + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
const task = (id: string, nickname: string, days: string[]): Sit['tasks'][number] => ({
  id, job: 'WATER', pot: { name: null, type: 'POT', material: null, diameterMm: null }, room: 'Kitchen',
  plants: [{ nickname, species: null, photo: null }], when: 'the top 2 inches are dry', amountMl: 250, days, done: null,
})

let sit: Sit
let sent: { method: string; path: string; key: unknown }[]
let answer: (() => Response) | undefined
beforeEach(() => {
  sent = []
  answer = undefined
  sit = {
    startsOn: inDays(-1), endsOn: inDays(8), today: today(), notes: 'The can is under the sink.',
    tasks: [task('a', 'Fern', [inDays(0), inDays(4)]), task('b', 'Mint', [inDays(3)])],
  }
  vi.stubGlobal('fetch', vi.fn(async (path: string, { method = 'GET', headers }: RequestInit) => {
    sent.push({ method, path, key: (headers as Record<string, string>).Authorization })
    if (answer) return answer()
    const [fern, mint] = sit.tasks as [Sit['tasks'][number], Sit['tasks'][number]]
    if (method === 'POST') sit = { ...sit, tasks: [{ ...fern, done: 'e1', days: [inDays(4)] }, mint] }
    if (method === 'DELETE') sit = { ...sit, tasks: [{ ...fern, done: null, days: [inDays(0), inDays(4)] }, mint] }
    return Response.json(sit)
  }))
})

it('shows today and what is coming, and ticks off and undoes', async () => {
  render(<SitPage sitKey="secret" />)
  expect(await screen.findByText('The can is under the sink.')).toBeVisible()
  const now = screen.getByRole('heading', { name: 'Today' }).closest('section')!
  expect(within(now).getByText(/if the top 2 inches are dry/)).toBeVisible()
  expect(within(now).getByText('About 250 ml last time')).toBeVisible()
  expect(within(now).queryByText('Mint')).toBeNull()
  const coming = screen.getByRole('heading', { name: 'Coming up' }).closest('section')!
  expect(within(coming).getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual([
    'Mint (Kitchen)', 'Fern (Kitchen)',
  ])

  fireEvent.click(screen.getByRole('button', { name: 'Watered Fern' }))
  expect(await screen.findByText('All done for today. Thank you!')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Watered Fern', pressed: true }))
  expect(await screen.findByText(/^1 to water/)).toBeVisible()
  expect(sent.map(({ method, path }) => `${method} ${path}`)).toEqual([
    'GET /api/sit', 'POST /api/sit/done', 'DELETE /api/sit/done/e1',
  ])
  expect(sent.every(({ key, path }) => key === 'Bearer secret' && !path.includes('secret'))).toBe(true)
})

it('waits until they left', async () => {
  sit = { ...sit, startsOn: today() }
  render(<SitPage sitKey="secret" />)
  expect(await screen.findByText(/^Nothing to do yet/)).toBeVisible()
  expect(screen.queryByRole('button', { name: /Watered/ })).toBeNull()
})

it('says when a tick did not save, and when the link is over', async () => {
  const { unmount } = render(<SitPage sitKey="secret" />)
  const tick = await screen.findByRole('button', { name: 'Watered Fern' })
  answer = () => Response.json({ error: 'Something went wrong' }, { status: 500 })
  fireEvent.click(tick)
  expect(await screen.findByRole('alert')).toHaveTextContent("That didn't save")
  expect(tick).toHaveAttribute('aria-pressed', 'false')
  unmount()

  answer = () => Response.json({ error: 'This link is no longer in use.' }, { status: 404 })
  render(<SitPage sitKey="secret" />)
  expect(await screen.findByRole('heading', { name: 'This link is no longer in use' })).toBeVisible()
})
