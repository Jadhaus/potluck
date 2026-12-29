import { reminderInput } from '@potluck/shared'
import { describe, expect, it } from 'vitest'
import { localTime } from './clock.js'
import { summaryWords, type Needy } from './summary.js'

const needy = (name: string, room: string | null = 'Kitchen', jobs: Needy['jobs'] = ['WATER']): Needy => ({
  to: { kind: 'PLANT', plantId: name },
  name,
  room,
  jobs,
})

describe('summaryWords', () => {
  it('has nothing to say when nothing needs care', () => {
    expect(summaryWords([])).toBeNull()
  })

  it.each([
    [needy('Fern'), 'Water Fern', 'Kitchen'],
    [needy('Fern', null, ['WATER', 'FERTILIZE']), 'Water and fertilize Fern', ''],
    [needy('Pothos', 'Hall', ['CHANGE_WATER']), 'Change the water for Pothos', 'Hall'],
    [needy('Blue', 'Hall', ['CHECK_SOIL']), 'Check the soil for Blue', 'Hall'],
    [needy('Blue', 'Hall', ['CHECK_SOIL', 'FERTILIZE']), 'Fertilize Blue, check the soil', 'Hall'],
    [needy('Monty', 'Hall', ['TIE_IN']), 'Tie in new growth for Monty', 'Hall'],
    [needy('Monty', 'Hall', ['WATER', 'WET_POLE', 'TIE_IN']), 'Water Monty, wet the pole and tie in new growth', 'Hall'],
  ])('names the job when there is one plant', (one, title, body) => {
    expect(summaryWords([one])).toEqual({ title, body })
  })

  it('counts jobs, and names a few plants by room', () => {
    const all = [needy('Ivy', 'Study', ['WATER', 'FERTILIZE']), needy('Fern'), needy('Basil'), needy('Stray', null)]
    expect(summaryWords(all)).toEqual({
      title: '4 to water, 1 to fertilize',
      body: 'Stray\nKitchen: Fern, Basil\nStudy: Ivy',
    })
  })

  it('counts soil to check apart from watering', () => {
    expect(summaryWords([needy('Ivy'), needy('Blue', 'Study', ['CHECK_SOIL'])])?.title).toBe('1 to water, 1 to check')
  })

  it('counts moss poles apart from watering', () => {
    const all = [needy('Ivy', 'Study', ['WATER', 'WET_POLE', 'TIE_IN']), needy('Fern'), needy('Monty', 'Study', ['WET_POLE'])]
    expect(summaryWords(all)?.title).toBe('2 to water, 2 poles to care for')
    expect(summaryWords(all.slice(0, 2))?.title).toBe('2 to water, 1 pole to care for')
  })

  it('counts by room when there are too many to name', () => {
    const all = ['A', 'B', 'C', 'D'].map((name) => needy(name)).concat(needy('E', 'Study', ['FERTILIZE']))
    expect(summaryWords(all)).toEqual({ title: '4 to water, 1 to fertilize', body: 'Kitchen (4), Study (1)' })
  })
})

describe('localTime', () => {
  const now = new Date('2026-07-01T02:05:00Z')
  it.each([
    ['America/Toronto', '2026-06-30', 22 * 60 + 5],
    ['Europe/Paris', '2026-07-01', 4 * 60 + 5],
    ['Asia/Kolkata', '2026-07-01', 7 * 60 + 35],
  ])('gives the day and minute in %s', (zone, day, minute) => {
    expect(localTime(now, zone)).toEqual({ day, minute })
  })

  it('counts midnight as the start of a day', () => {
    expect(localTime(new Date('2026-07-01T00:00:00Z'), 'UTC')).toEqual({ day: '2026-07-01', minute: 0 })
  })
})

describe('reminderInput', () => {
  const input = (endpoint: string, more = {}) => ({
    at: '09:00',
    timeZone: 'Europe/Paris',
    device: { endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } },
    ...more,
  })
  const ok = (value: object) => reminderInput.safeParse(value).success

  it.each([
    'https://fcm.googleapis.com/fcm/send/abc:def',
    'https://web.push.apple.com/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-by3p.notify.windows.com/w/?token=abc',
  ])('takes %s', (address) => expect(ok(input(address))).toBe(true))

  // The server sends requests there, so it mustn't be talked into any other address.
  it.each([
    'http://web.push.apple.com/abc',
    'https://192.168.1.1/',
    'https://localhost/',
    'https://push.apple.com.example.com/',
    'https://evilpush.apple.com.example.com/',
    'https://example.com/?push.apple.com',
    'https://push.apple.com@example.com/',
    'https://notpush.apple.com.evil/',
    'https://xpush.apple.com/',
  ])('refuses %s', (address) => expect(ok(input(address))).toBe(false))

  it('refuses a time or time zone that there is none of', () => {
    const good = 'https://web.push.apple.com/abc'
    expect(ok(input(good, { at: '24:00' }))).toBe(false)
    expect(ok(input(good, { at: '9:00' }))).toBe(false)
    expect(ok(input(good, { timeZone: 'Mars/Base' }))).toBe(false)
  })
})
