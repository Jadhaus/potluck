import { z } from 'zod'

/** The push services of the browsers there are. The server sends to these addresses and no others. */
const pushHosts =
  /(^|\.)(fcm\.googleapis\.com|jmt17\.google\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/

function isTimeZone(timeZone: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone })
    return true
  } catch {
    return false
  }
}

const endpoint = z
  .url({
    protocol: /^https$/,
    hostname: pushHosts,
    error: "Potluck doesn't know this browser's notification service.",
  })
  .max(2000)
const key = (bytes: number) => z.string().regex(new RegExp(`^[A-Za-z0-9_-]{${Math.ceil((bytes * 4) / 3)}}=*$`))

/** What a browser gives when it agrees to show notifications. */
export const deviceSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: key(65), auth: key(16) }),
})

export const reminderInput = z.strictObject({
  /** 24-hour HH:MM, where the person is. */
  at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Choose a time.'),
  timeZone: z.string().max(64).refine(isTimeZone, "Potluck doesn't know this time zone."),
  /** The one it was set on, which gets reminders from now on. */
  device: deviceSchema,
})
export const oneDevice = z.strictObject({ endpoint })

export const reminderSchema = z.object({
  /** What a browser needs before it lets this Potluck send to it. */
  publicKey: z.string(),
  /** Null until it's first turned on. */
  at: z.string().nullable(),
  /** The addresses of my devices that get it. */
  devices: z.array(z.string()),
})

export type Device = z.infer<typeof deviceSchema>
export type Reminder = z.infer<typeof reminderSchema>
export type ReminderInput = z.infer<typeof reminderInput>
