import type { ClaudeSettings, Person, RoomSensors } from '@potluck/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { api, type Everything } from './api'
import { accessWords, ClaudeForm, ConnectClaude } from './Claude'
import { ExportForm } from './exporting'
import { useHousehold, useMe } from './owners'
import { SoilMixes } from './recipes'
import { DailyReminder, reminderWords, useReminder } from './reminders'
import { RoomSensorList, sensorWords } from './rooms'
import { SeasonForm, seasonWords } from './schedule'
import { Sheet } from './Sheet'
import { Supplies, supplyWords } from './supplies'
import { PrintTags } from './tags'
import { Away, tripWords } from './trip'
import { Button, Form, GoRow, SheetActions, SignOut, TextField } from './ui'

type Step = 'list' | 'people' | 'winter' | 'invite' | 'rename' | 'reminder' | 'claude' | 'connect' | 'export' | 'tags' | 'mixes' | 'supplies' | 'trip' | 'rooms' | { remove: Person }

/** "You and Sam", or how many there are when it's more than two. */
function peopleWords(people: Person[], me: Person): string {
  const others = people.filter(({ id }) => id !== me.id)
  if (others.length > 1) return `You and ${others.length} others`
  return others[0] ? `You and ${others[0].name}` : 'Only you'
}

/** The button for everything that isn't about one plant or pot. */
export function Settings(props: {
  /** Missing until it has loaded. */
  everything: Everything | undefined
  /** Loads it again, because the winter setting moves dates. */
  reload: () => Promise<unknown>
}) {
  const { everything, reload } = props
  const me = useMe()
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)

  function close() {
    flushSync(() => setOpen(false))
    opener.current?.focus({ preventScroll: true })
  }

  if (!me && !everything) return null
  return (
    <>
      <Button ref={opener} look="quiet" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Settings
      </Button>
      {open && <SettingsSheet everything={everything} reload={reload} onClose={close} />}
    </>
  )
}

/** One row for each setting. Without sign-in, only those that aren't one person's. */
function SettingsSheet(props: {
  everything: Everything | undefined
  reload: () => Promise<unknown>
  onClose: () => void
}) {
  const { everything, reload, onClose } = props
  const { me, people: known, loadPeople, onRenamed } = useHousehold()
  const signedIn = me !== null
  const [people, setPeople] = useState<Person[] | 'failed'>(known)
  const [step, setStep] = useState<Step>('list')
  const [done, setDone] = useState('')
  // Its row only shows once this is known, and on a Potluck that's set up for it.
  const [claude, setClaude] = useState<ClaudeSettings>(null)
  const [sensors, setSensors] = useState<RoomSensors>(null)
  const reminder = useReminder(me)

  const load = useCallback(
    () =>
      loadPeople().then(setPeople, () => {
        setPeople('failed')
      }),
    [loadPeople],
  )
  useEffect(() => {
    if (!signedIn) return
    void load()
    void api.claude().then(setClaude, () => {})
  }, [load, signedIn])
  useEffect(() => {
    void api.roomSensors().then(setSensors, () => {})
  }, [])

  function go(next: Step) {
    setDone('')
    setStep(next)
  }

  async function finish(message: string, to: 'list' | 'people' = 'list') {
    // Already saved, so a list that won't load mustn't look like a failed save.
    if (to === 'people') await load()
    setStep(to)
    // Screen readers only announce a change to something that's already on the page.
    setTimeout(() => setDone(message), 100)
  }

  if (step === 'invite') {
    return (
      <Form
        key="invite"
        title="Invite someone"
        submit="Invite"
        onCancel={() => go('people')}
        onSubmit={async (data) => {
          const person = await api.invite({
            name: String(data.get('name')),
            email: String(data.get('email')),
          })
          await finish(`${person.name} can now use Potluck, signing in with ${person.email}.`, 'people')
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

  if (step === 'rename' && me) {
    return (
      <Form
        key="rename"
        title="Change your name"
        submit="Save"
        onCancel={() => go('people')}
        onSubmit={async (data) => {
          const person = await api.rename(String(data.get('name')))
          onRenamed(person)
          await finish(`You're now ${person.name}.`, 'people')
        }}
      >
        <TextField label="Name" name="name" required maxLength={60} defaultValue={me.name} />
        <p>It shows next to the care you log, including past care.</p>
      </Form>
    )
  }

  if (step === 'reminder' && me) {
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

  if (step === 'mixes' && everything) {
    return <SoilMixes key="mixes" everything={everything} reload={reload} onBack={() => go('list')} />
  }

  if (step === 'supplies' && everything) {
    return <Supplies key="supplies" everything={everything} reload={reload} onBack={() => go('list')} />
  }

  if (step === 'trip' && everything) {
    return <Away key="trip" everything={everything} reload={reload} onBack={() => go('list')} />
  }

  if (step === 'rooms' && everything && sensors) {
    return (
      <RoomSensorList
        key="rooms"
        everything={everything}
        sensors={sensors}
        onSensors={setSensors}
        reload={reload}
        onBack={() => go('list')}
      />
    )
  }

  if (step === 'tags' && everything) {
    return <PrintTags key="tags" everything={everything} onBack={() => go('list')} />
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
        onCancel={() => go('people')}
        onSubmit={async () => {
          await api.removePerson(id)
          await finish(`${name} can't open Potluck any more.`, 'people')
        }}
      >
        <p>They won't be able to open Potluck any more. The care they logged stays, with their name, and
          their plants count as shared.</p>
        <p>You can invite them again later.</p>
      </Form>
    )
  }

  if (step === 'winter' && everything) {
    return (
      <SeasonForm
        key="winter"
        everything={everything}
        onCancel={() => go('list')}
        onDone={async ({ message }) => {
          // Already saved, so a list that won't load mustn't look like a failed save.
          await reload().catch(() => {})
          await finish(message)
        }}
      />
    )
  }

  const said = (
    <p role="status" className="font-semibold wrap-anywhere">
      {done}
    </p>
  )

  if (step === 'people' && me) {
    return (
      <Sheet key="people" title="People" onLeave={() => go('list')}>
        <div className="-mt-3">
          <p className="text-muted">Everyone here sees the same plants and can log care.</p>
          {said}
        </div>
        {people === 'failed' ? (
          <p role="alert">Couldn't load the list. Go back and try again.</p>
        ) : (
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
        <SheetActions>
          <Button look="primary" onClick={() => go('invite')}>
            Invite someone
          </Button>
          <Button className="ml-auto" onClick={() => go('list')}>
            Back
          </Button>
        </SheetActions>
      </Sheet>
    )
  }

  return (
    <Sheet key="list" title="Settings" onLeave={onClose}>
      <div className="-mt-3">
        {me && <p className="text-muted wrap-anywhere">Signed in as {me.name}</p>}
        {said}
      </div>
      <div className="-mt-2 divide-y divide-line border-b border-line">
        {me && (
          <GoRow title="Daily reminder" value={reminderWords(reminder)} onClick={() => go('reminder')} />
        )}
        {everything && (
          <GoRow title="Winter" value={seasonWords(everything.season)} onClick={() => go('winter')} />
        )}
        {everything && sensors && (
          <GoRow title="Room sensors" value={sensorWords(sensors, everything)} onClick={() => go('rooms')} />
        )}
        {everything && (
          <GoRow title="Going away" value={tripWords(everything.trip)} onClick={() => go('trip')} />
        )}
        {everything && (
          <GoRow
            title="Soil mixes"
            value={everything.recipes.length > 0 ? `${everything.recipes.length} of your own` : 'Recipes'}
            onClick={() => go('mixes')}
          />
        )}
        {everything && (
          <GoRow title="Supplies" value={supplyWords(everything.supplies)} onClick={() => go('supplies')} />
        )}
        {me && (
          <GoRow
            title="People"
            value={people === 'failed' ? '' : peopleWords(people, me)}
            onClick={() => go('people')}
          />
        )}
        {claude && (
          <GoRow title="Claude" value={accessWords(claude.access)} onClick={() => go('claude')} />
        )}
        {everything && <GoRow title="Pot tags" value="Print QR codes" onClick={() => go('tags')} />}
        <GoRow title="Your data" value="Download a copy" onClick={() => go('export')} />
      </div>
      {me && (
        <div className="-mt-2">
          <SignOut>Sign out</SignOut>
          <p className="text-[0.9375rem] text-muted">
            This also signs you out of other apps that use the same login.
          </p>
        </div>
      )}
      <SheetActions>
        <Button className="ml-auto" onClick={onClose}>
          Close
        </Button>
      </SheetActions>
    </Sheet>
  )
}
