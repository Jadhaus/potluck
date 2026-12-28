import { type ClaudeAccess, type ClaudeSettings } from '@potluck/shared'
import { useState } from 'react'
import { api } from './api'
import { Sheet } from './Sheet'
import { Button, Form, Radio, SheetActions } from './ui'

type Settings = NonNullable<ClaudeSettings>

const choices = {
  OFF: { label: 'Off', hint: "Claude can't see anything here." },
  READ: { label: 'Look only', hint: 'See plants, pots, rooms, care and the names of people here.' },
  CHANGE: {
    label: 'Look and make changes',
    hint: "Also log care under your name, and add, move and update plants and pots. It can't delete plants or pots.",
  },
} satisfies Record<ClaudeAccess, { label: string; hint: string }>

export const accessWords = (access: ClaudeAccess) => choices[access].label

/** What Claude may do as this person. Each person chooses for themselves. */
export function ClaudeForm(props: {
  settings: Settings
  onSaved: (now: Settings) => void
  onConnect: () => void
  onCancel: () => void
}) {
  const { settings } = props
  return (
    <Form
      title="Claude"
      submit="Save"
      onCancel={props.onCancel}
      onSubmit={async (data) => {
        const now = await api.setClaude(data.get('access') as ClaudeAccess)
        if (now) props.onSaved(now)
      }}
    >
      <p>Ask Claude what needs water and why, or tell it what you did.</p>
      <fieldset>
        <legend className="mb-1 font-semibold">What Claude can do for you</legend>
        <div className="grid gap-2">
          {Object.entries(choices).map(([value, { label, hint }]) => (
            <Radio
              key={value}
              name="access"
              value={value}
              label={label}
              hint={hint}
              defaultChecked={value === settings.access}
            />
          ))}
        </div>
      </fieldset>
      <p className="text-muted">This is only for you. Everyone here chooses their own.</p>
      {settings.access !== 'OFF' && (
        <Button look="quiet" className="justify-self-start" onClick={props.onConnect}>
          How to connect Claude
        </Button>
      )}
    </Form>
  )
}

/** The steps that happen in Claude, not here. */
export function ConnectClaude({ url, onClose }: { url: string; onClose: () => void }) {
  const [copied, setCopied] = useState('')
  const copy = () =>
    navigator.clipboard.writeText(url).then(
      () => setCopied('Copied.'),
      () => setCopied("Couldn't copy it. Select the address instead."),
    )
  return (
    <Sheet title="Connect Claude" onLeave={onClose}>
      <p>You only do this once. After that it works wherever you use Claude, including your phone.</p>
      <ol className="grid list-decimal gap-3 pl-5">
        <li>
          In Claude, open <strong>Customize</strong>, then <strong>Connectors</strong>, and choose{' '}
          <strong>Add custom connector</strong>.
        </li>
        <li>
          Name it Potluck, and give it this address:
          <span className="mt-1 block font-semibold wrap-anywhere select-all">{url}</span>
          <span className="flex flex-wrap items-center gap-x-3">
            <Button look="quiet" onClick={() => void copy()}>
              Copy address
            </Button>
            <span role="status">{copied}</span>
          </span>
        </li>
        <li>
          Choose <strong>Connect</strong>, and sign in the way you do for Potluck.
        </li>
      </ol>
      <SheetActions>
        <Button look="primary" onClick={onClose}>
          Done
        </Button>
      </SheetActions>
    </Sheet>
  )
}
