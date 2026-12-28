import type { Person, Reminder } from '@potluck/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError } from './api'
import { Sheet } from './Sheet'
import { Button, Form, SheetActions, TextField } from './ui'

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

const canNotify = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
/** iPhones and iPads only allow it for apps on the home screen. An iPad says it's a Mac. */
const needsHomeScreen = () =>
  !canNotify() &&
  (/iPhone|iPad/.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1))

/** "9:00 AM", in the reader's own style. */
export const timeWords = (at: string) =>
  new Date(`2000-01-01T${at}`).toLocaleTimeString(undefined, { timeStyle: 'short' })

const savedKey = 'potluck-reminder'
interface SavedDevice {
  personId: string
  endpoint: string
  timeZone: string
}
/** What the server was last told about this device. */
function savedDevice(): SavedDevice | null {
  try {
    return JSON.parse(localStorage.getItem(savedKey) ?? 'null')
  } catch {
    return null // Some browsers block storage.
  }
}
function saveDevice(device: SavedDevice | null) {
  try {
    if (device) localStorage.setItem(savedKey, JSON.stringify(device))
    else localStorage.removeItem(savedKey)
  } catch {
    // Reminders still work, until the browser changes this device's address.
  }
}

async function currentSubscription() {
  const registration = canNotify() ? await navigator.serviceWorker.getRegistration() : undefined
  return (await registration?.pushManager.getSubscription()) ?? null
}

async function subscribe(publicKey: string) {
  const { pushManager } = await navigator.serviceWorker.ready
  const options = {
    userVisibleOnly: true,
    applicationServerKey: Uint8Array.from(
      atob(publicKey.replaceAll('-', '+').replaceAll('_', '/')),
      (letter) => letter.charCodeAt(0),
    ),
  }
  try {
    return await pushManager.subscribe(options)
  } catch (err) {
    // One made for another Potluck at this address is in the way.
    const old = await pushManager.getSubscription()
    if (!old) throw err
    await old.unsubscribe()
    return pushManager.subscribe(options)
  }
}

async function register(personId: string, at: string, subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON()
  const device = { endpoint: endpoint ?? '', keys: { p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' } }
  const reminder = await api.setReminder({ at, timeZone: timeZone(), device })
  saveDevice({ personId, endpoint: device.endpoint, timeZone: timeZone() })
  return reminder
}

/**
 * Browsers change a device's address now and then, and people travel. Tells the server if either
 * happened. It costs no request when nothing changed.
 */
export async function keepReminder({ id }: Person) {
  const saved = savedDevice()
  if (saved?.personId !== id || !canNotify() || Notification.permission !== 'granted') return
  const subscription = await currentSubscription()
  if (subscription?.endpoint === saved.endpoint && saved.timeZone === timeZone()) return
  const { at, publicKey } = await api.reminder()
  if (at && (await navigator.serviceWorker.getRegistration())) {
    await register(id, at, subscription ?? (await subscribe(publicKey)))
  }
}

/** The reminder, and this device's own address if it gets it. It belongs to a person, so not without one. */
export function useReminder(me: Person | null) {
  const [reminder, setReminder] = useState<Reminder | 'failed'>()
  const [endpoint, setEndpoint] = useState<string>()

  const show = useCallback(async (now: Reminder) => {
    const mine = (await currentSubscription().catch(() => null))?.endpoint
    setEndpoint(mine && now.devices.includes(mine) ? mine : undefined)
    setReminder(now)
  }, [])
  const load = useCallback(() => {
    setReminder(undefined)
    return api.reminder().then(show, () => setReminder('failed'))
  }, [show])
  const signedIn = me !== null
  useEffect(() => {
    if (!signedIn) return
    let stopped = false
    void api.reminder().then(
      (now) => (stopped ? undefined : show(now)),
      () => {
        if (!stopped) setReminder('failed')
      },
    )
    return () => {
      stopped = true
    }
  }, [show, signedIn])

  return { reminder, endpoint, show, load }
}

/** When it comes, for its row in a list. Empty until that's known. */
export function reminderWords({ reminder, endpoint }: ReturnType<typeof useReminder>): string {
  if (!reminder || reminder === 'failed') return ''
  if (!reminder.at || reminder.devices.length === 0) return 'Off'
  return endpoint ? timeWords(reminder.at) : 'Off on this device'
}

const explained = 'One notification a day with what needs care. None on days with nothing to do.'

/** Turning the daily reminder on and off for this device, and choosing its time. */
export function DailyReminder(props: {
  me: Person
  /** Whether anyone else is here to share plants with. */
  sharing: boolean
  state: ReturnType<typeof useReminder>
  onDone: (message: string) => void
  onBack: () => void
}) {
  const { me, sharing, onDone, onBack } = props
  const { reminder, endpoint, show, load } = props.state
  const [note, setNote] = useState<{ message: string; wrong?: boolean }>()
  const busy = useRef(false)

  // Ready before the button is pressed, because Safari wants the rest to happen right away.
  useEffect(() => {
    if (canNotify()) navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [])

  if (!canNotify()) {
    return (
      <Sheet title="Daily reminder" onLeave={onBack}>
        <p>{explained}</p>
        {needsHomeScreen() ? (
          <>
            <p className="font-semibold">On this device, it needs Potluck on your home screen:</p>
            <ol className="-mt-2 list-decimal space-y-1.5 pl-6">
              <li>In your browser, tap Share. It may be behind the three dots.</li>
              <li>Choose Add to Home Screen, then Add.</li>
              <li>Open Potluck from its new icon, and turn the reminder on there. You may have to sign in again.</li>
            </ol>
          </>
        ) : (
          <p className="font-semibold">This browser can't show notifications. Try another one.</p>
        )}
        <SheetActions>
          <Button onClick={onBack}>Back</Button>
        </SheetActions>
      </Sheet>
    )
  }

  if (!reminder || reminder === 'failed') {
    return (
      <Sheet title="Daily reminder" onLeave={onBack}>
        {reminder ? <p role="alert">Couldn't load your reminder.</p> : <p>Loading…</p>}
        <SheetActions>
          {reminder && (
            <Button look="primary" onClick={() => void load()}>
              Try again
            </Button>
          )}
          <Button onClick={onBack}>Back</Button>
        </SheetActions>
      </Sheet>
    )
  }

  async function save(at: string, publicKey: string) {
    // First of all, while the browser still counts it as an answer to the tap.
    const answer = await Notification.requestPermission()
    if (answer === 'denied') {
      throw new ApiError(
        "Notifications are blocked. Allow them for Potluck in this device's settings, then try again.",
      )
    }
    if (answer !== 'granted') throw new ApiError('Not turned on. Try again, and choose Allow when asked.')
    let subscription: PushSubscription
    try {
      subscription = await subscribe(publicKey)
    } catch {
      throw new ApiError("This browser couldn't turn on notifications. Try again, or use another one.")
    }
    await show(await register(me.id, at, subscription))
    onDone(`You'll get a reminder at ${timeWords(at)}, on days when something needs care.`)
  }

  /** One of the two smaller buttons. The sheet stays open, so it says how it went. */
  async function run(action: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    setNote(undefined)
    try {
      await action()
    } catch (err) {
      setNote({ message: err instanceof ApiError ? err.message : 'Something went wrong. Try again.', wrong: true })
    } finally {
      busy.current = false
    }
  }

  const test = (to: string) =>
    run(async () => {
      try {
        await api.testReminder(to)
        setNote({ message: 'Test sent. It should show up in a few seconds.' })
      } finally {
        await api.reminder().then(show, () => {})
      }
    })

  const turnOff = (to: string) =>
    run(async () => {
      const now = await api.dropDevice(to)
      saveDevice(null)
      // The server has already forgotten it, so nothing more is sent even if this fails.
      await (await currentSubscription())?.unsubscribe().catch(() => false)
      await show(now)
      onDone('Reminders are off on this device.')
    })

  return (
    <Form
      title="Daily reminder"
      submit={endpoint ? 'Save' : 'Turn on'}
      onCancel={onBack}
      onSubmit={(data) => save(String(data.get('at')), reminder.publicKey)}
    >
      <p>
        {explained}
        {sharing && ' It covers your plants and the shared ones.'}
      </p>
      <TextField label="Time" name="at" type="time" required defaultValue={reminder.at ?? '09:00'} />
      {endpoint && (
        <div className="flex flex-wrap gap-x-5">
          <Button look="quiet" onClick={() => void test(endpoint)}>
            Send a test
          </Button>
          <Button look="quiet" onClick={() => void turnOff(endpoint)}>
            Turn off on this device
          </Button>
        </div>
      )}
      <p role="status" className={`-mt-2 font-semibold ${note?.wrong ? 'text-warning' : ''}`}>
        {note?.message}
      </p>
    </Form>
  )
}
