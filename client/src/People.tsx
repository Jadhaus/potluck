import type { ClaudeSettings, Person } from '@potluck/shared'
import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { accessWords, ClaudeForm, ConnectClaude } from './Claude'
import { ExportForm } from './exporting'
import { DailyReminder, reminderWords, useReminder } from './reminders'
import { Sheet } from './Sheet'
import { Button, Form, GoRow, SheetActions, SignOut, TextField } from './ui'

type Step = 'list' | 'invite' | 'rename' | 'reminder' | 'claude' | 'connect' | 'export' | { remove: Person }

/** Everyone who can use this Potluck, and inviting or removing them. */
export function People(props: {
  me: Person
  load: () => Promise<Person[]>
  onRenamed: (me: Person) => void
  onClose: () => void
}) {
  const { me, load: loadPeople } = props
  const [people, setPeople] = useState<Person[] | 'failed'>()
  const [step, setStep] = useState<Step>('list')
  const [done, setDone] = useState('')
  // Its row only shows once this is known, and on a Potluck that's set up for it.
  const [claude, setClaude] = useState<ClaudeSettings>(null)
  const reminder = useReminder()

  const load = useCallback(
    () =>
      loadPeople().then(setPeople, () => {
        setPeople('failed')
      }),
    [loadPeople],
  )
  useEffect(() => void load(), [load])
  useEffect(() => void api.claude().then(setClaude, () => {}), [])

  function go(next: Step) {
    setDone('')
    setStep(next)
  }

  async function finish(message: string) {
    // Already saved, so a list that won't load mustn't look like a failed save.
    await load()
    setStep('list')
    // Screen readers only announce a change to something that's already on the page.
    setTimeout(() => setDone(message), 100)
  }

  if (step === 'invite') {
    return (
      <Form
        key="invite"
        title="Invite someone"
        submit="Invite"
        onCancel={() => go('list')}
        onSubmit={async (data) => {
          const person = await api.invite({
            name: String(data.get('name')),
            email: String(data.get('email')),
          })
          await finish(`${person.name} can now use Potluck, signing in with ${person.email}.`)
        }}
      >
        <TextField label="Name" name="name" required maxLength={60} autoComplete="off" />
        <TextField
          label="Email they sign in with"
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="off"
        />
        <p>
          Potluck doesn't send an email. Their address also has to be allowed in Cloudflare Access,
          your home's login. Then send them this page's address.
        </p>
      </Form>
    )
  }

  if (step === 'rename') {
    return (
      <Form
        key="rename"
        title="Change your name"
        submit="Save"
        onCancel={() => go('list')}
        onSubmit={async (data) => {
          const person = await api.rename(String(data.get('name')))
          props.onRenamed(person)
          await finish(`You're now ${person.name}.`)
        }}
      >
        <TextField label="Name" name="name" required maxLength={60} defaultValue={me.name} />
        <p>It shows next to the care you log, including past care.</p>
      </Form>
    )
  }

  if (step === 'reminder') {
    return (
      <DailyReminder
        key="reminder"
        me={me}
        sharing={Array.isArray(people) && people.length > 1}
        state={reminder}
        onDone={(message) => void finish(message)}
        onBack={() => go('list')}
      />
    )
  }

  if (step === 'claude' && claude) {
    return (
      <ClaudeForm
        key="claude"
        settings={claude}
        onConnect={() => go('connect')}
        onCancel={() => go('list')}
        onSaved={(now) => {
          setClaude(now)
          if (claude.access === 'OFF' && now.access !== 'OFF') return go('connect')
          const words = { OFF: 'Claude is off.', READ: 'Claude can only look now.', CHANGE: 'Claude can make changes now.' }
          const notice = now.access === 'OFF' ? '' : ' Start a new chat so it notices.'
          void finish(now.access === claude.access ? '' : `${words[now.access]}${notice}`)
        }}
      />
    )
  }

  if (step === 'connect' && claude) {
    return <ConnectClaude key="connect" url={claude.url} onClose={() => go('list')} />
  }

  if (step === 'export') {
    return (
      <ExportForm
        key="export"
        onStarted={() => void finish('Your download is starting.')}
        onCancel={() => go('list')}
      />
    )
  }

  if (typeof step === 'object') {
    const { id, name } = step.remove
    return (
      <Form
        key="remove"
        title={`Remove ${name}?`}
        submit={`Remove ${name}`}
        danger
        cancel="Keep"
        onCancel={() => go('list')}
        onSubmit={async () => {
          await api.removePerson(id)
          await finish(`${name} can't open Potluck any more.`)
        }}
      >
        <p>They won't be able to open Potluck any more. The care they logged stays, with their name, and
          their plants count as shared.</p>
        <p>You can invite them again later.</p>
      </Form>
    )
  }

  return (
    <Sheet key="list" title="People" onLeave={props.onClose}>
      <div className="-mt-3">
        <p className="text-muted">Everyone here sees the same plants and can log care.</p>
        <p role="status" className="font-semibold wrap-anywhere">
          {done}
        </p>
      </div>
      {people === undefined && <p>Loading…</p>}
      {people === 'failed' && <p role="alert">Couldn't load the list. Close this and try again.</p>}
      {Array.isArray(people) && (
        <ul className="grid gap-3">
          {people.map((person) => (
            <li key={person.id} className="flex items-center gap-3 wrap-anywhere">
              <div className="min-w-0 flex-1">
                <span className="font-semibold">{person.name}</span>
                {person.id === me.id && ' (you)'}
                <span className="block text-muted">{person.email}</span>
              </div>
              {person.id === me.id ? (
                <Button look="quiet" onClick={() => go('rename')}>
                  Change name
                </Button>
              ) : (
                <Button
                  look="quiet"
                  aria-label={`Remove ${person.name}`}
                  onClick={() => go({ remove: person })}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="divide-y divide-line border-y border-line">
        <GoRow title="Daily reminder" value={reminderWords(reminder)} onClick={() => go('reminder')} />
        {claude && (
          <GoRow title="Claude" value={accessWords(claude.access)} onClick={() => go('claude')} />
        )}
        <GoRow title="Your data" value="Download a copy" onClick={() => go('export')} />
      </div>
      <div className="-mt-2">
        <SignOut>Sign out</SignOut>
        <p className="text-[0.9375rem] text-muted">
          This also signs you out of other apps that use the same login.
        </p>
      </div>
      <SheetActions>
        <Button look="primary" onClick={() => go('invite')}>
          Invite someone
        </Button>
        <Button className="ml-auto" onClick={props.onClose}>
          Close
        </Button>
      </SheetActions>
    </Sheet>
  )
}
