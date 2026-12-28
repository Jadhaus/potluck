import { z } from 'zod'

const name = z.string().trim().min(1, 'Enter a name.').max(60)

export const nameInput = z.strictObject({ name })
export const personInput = z.strictObject({
  name,
  /** The address they sign in with. */
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("That doesn't look like an email address.")),
})

const plantIds = z.array(z.string().min(1).max(32)).max(5000)
/** Plants to make mine, and any of mine to make shared. The rest stay as they are. */
export const myPlantsInput = z.strictObject({ add: plantIds, remove: plantIds })

export const personSchema = z.object({ id: z.string(), name: z.string(), email: z.string() })
/** Null when this Potluck runs without sign-in. */
export const meSchema = personSchema.nullable()

/** What Claude may do for someone: nothing, read, or also log care and add and update plants. */
export const claudeAccess = ['OFF', 'READ', 'CHANGE'] as const
export const claudeInput = z.strictObject({ access: z.enum(claudeAccess) })
/** Null when this Potluck isn't set up for Claude. */
export const claudeSchema = z
  .object({
    access: z.enum(claudeAccess),
    /** The address to give Claude. */
    url: z.string(),
  })
  .nullable()

export type ClaudeAccess = (typeof claudeAccess)[number]
export type ClaudeSettings = z.infer<typeof claudeSchema>
export type Person = z.infer<typeof personSchema>
export type MyPlantsInput = z.infer<typeof myPlantsInput>
export type PersonInput = z.infer<typeof personInput>
