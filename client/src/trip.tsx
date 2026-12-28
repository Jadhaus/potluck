import type { Trip } from '@potluck/shared'
import { useEffect, useRef, useState } from 'react'
import { api, ApiError, type Everything } from './api'
import { target } from './care'
import { read } from './forms'
import { listItems, type Item } from './LogRoom'
import { Sheet } from './Sheet'
import { listUndated } from './Today'
import { Button, Checkbox, Fold, Form, SheetActions, TextArea, TextField } from './ui'
import { nearDay, today } from './words'

const dayMs = 24 * 60 * 60 * 1000
const plus = (day: string, days: number) => new Date(Date.parse(day) + days * dayMs).toISOString().slice(0, 10)
/** When Today starts to ask. The plan counts on one last round in these days too. */
const remindDays = 3

type Watering = Trip['waterings'][number] & { item: Item }

const spanWords = ({ startsOn, endsOn }: Trip) => `${nearDay(startsOn)} to ${nearDay(endsOn)}`
/** For its row in Settings. */
export const tripWords = (trip: Trip | null) => (trip ? spanWords(trip) : 'Nothing planned')

/** From a few days before, until the day they leave. */
export const leavingSoon = (trip: Trip | null): boolean =>
  trip !== null && today() <= trip.startsOn && today() >= plus(trip.startsOn, -remindDays)

/** By room, so nobody walks back and forth. */
function itemsByRoom(everything: Everything): Item[] {
  const items = listItems(everything)
  return [...everything.locations.map(({ id }) => id), undefined].flatMap((room) =>
    items.filter((item) => item.room?.id === room),
  )
}
const listWaterings = (everything: Everything): Watering[] =>
  itemsByRoom(everything).flatMap((item) =>
    (everything.trip?.waterings ?? []).filter(({ id }) => id === item.id).map((watering) => ({ ...watering, item })),
  )
export const listBefore = (everything: Everything) => listWaterings(everything).filter(({ before }) => before)

/** Up to three days by name, because more is a rhythm and not a list. */
function awayWords(days: string[]): string {
  const [first, second] = days
  if (!first) return ''
  if (days.length <= 3) return `Around ${new Intl.ListFormat('en').format(days.map(nearDay))}`
  const gap = Math.round((Date.parse(second!) - Date.parse(first)) / dayMs)
  return `${days.length} times, about every ${gap === 1 ? 'day' : `${gap} days`} from ${nearDay(first)}`
}

/** Rows under the room they're in, which is said once. */
function ByRoom({ rows }: { rows: { item: Item; words: string }[] }) {
  const rooms = new Map<string, typeof rows>()
  for (const row of rows) {
    const name = row.item.room?.name ?? 'No room set'
    rooms.set(name, [...(rooms.get(name) ?? []), row])
  }
  return (
    <div className="mt-2 grid gap-3">
      {[...rooms].map(([name, here]) => (
        <section key={name}>
          <h4 className="font-sans text-[0.9375rem] font-semibold wrap-anywhere text-muted">{name}</h4>
          <ul className="divide-y divide-line">
            {here.map(({ item, words }) => (
              <li key={item.id} className="py-1.5 wrap-anywhere">
                <span className="block font-semibold">{item.short.name}</span>{' '}
                <span className="block text-[0.9375rem] text-muted">
                  {[item.short.extra, words].filter(Boolean).join('\u00a0· ')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

type Step = 'plan' | 'days' | 'log' | 'cancel' | 'sitter' | 'unsit'

/** The days everyone is away, and what the plants need because of it. */
export function Away(props: {
  everything: Everything
  reload: () => Promise<unknown>
  onBack: () => void
  closeWords?: string
}) {
  const { everything, reload, onBack, closeWords = 'Back' } = props
  const { trip } = everything
  const [step, setStep] = useState<Step>('plan')
  const [done, setDone] = useState('')
  const said = useRef<HTMLParagraphElement>(null)
  // The button that was pressed is gone, so the focus goes to what happened.
  useEffect(() => {
    if (done) said.current?.focus()
  }, [done])

  async function finish(message: string) {
    // Already saved, so a list that won't load mustn't look like a failed save.
    await reload().catch(() => {})
    setStep('plan')
    setTimeout(() => setDone(message), 100)
  }
  function go(next: Step) {
    setDone('')
    setStep(next)
  }

  if (step === 'days' || (!trip && step !== 'plan')) {
    return (
      <Form
        key="days"
        title={trip ? 'Change your days' : 'Plan a trip'}
        submit={trip ? 'Save days' : 'Plan it'}
        onCancel={() => go('plan')}
        onSubmit={async (data) => {
          await api.setTrip({ startsOn: read(data, 'startsOn') ?? '', endsOn: read(data, 'endsOn') ?? '' })
          await finish(trip ? 'Days changed.' : 'Trip planned.')
        }}
      >
        <TextField label="Day you leave" name="startsOn" type="date" required defaultValue={trip?.startsOn} />
        <TextField
          label="Day you're back"
          name="endsOn"
          type="date"
          required
          min={today()}
          defaultValue={trip?.endsOn}
          hint="You can water again that day."
        />
      </Form>
    )
  }

  if (step === 'cancel' && trip) {
    return (
      <Form
        key="cancel"
        title="Cancel this trip?"
        submit="Cancel trip"
        danger
        cancel="Keep it"
        onCancel={() => go('plan')}
        onSubmit={async () => {
          await api.removeTrip(trip.id)
          await finish('Trip cancelled.')
        }}
      >
        <p>Its lists go away. Care you logged stays, and watering dates don't change.</p>
      </Form>
    )
  }

  if (step === 'sitter' && trip) {
    const { sitter } = trip
    return (
      <Form
        key="sitter"
        title={sitter ? 'Notes for your sitter' : 'Make a sitter link'}
        submit={sitter ? 'Save notes' : 'Make link'}
        onCancel={() => go('plan')}
        onSubmit={async (data) => {
          await api.setSitter(trip.id, { notes: read(data, 'notes') ?? null })
          await finish(sitter ? 'Notes saved.' : 'Link made. Send it to your sitter.')
        }}
      >
        {!sitter && (
          <p>
            Anyone with the link can see and tick off this trip's watering, with plant names, photos and rooms. It
            needs no account, shows nothing else, and stops the day after you're back.
          </p>
        )}
        <TextArea
          label="Notes"
          name="notes"
          maxLength={1000}
          defaultValue={sitter?.notes ?? ''}
          hint="Such as where the watering can is. Leave out door codes and your address."
        />
      </Form>
    )
  }

  if (step === 'unsit' && trip) {
    return (
      <Form
        key="unsit"
        title="Turn off the sitter's link?"
        submit="Turn off link"
        danger
        cancel="Keep it"
        onCancel={() => go('plan')}
        onSubmit={async () => {
          await api.removeSitter(trip.id)
          await finish('Link turned off.')
        }}
      >
        <p>It stops working right away, for good. You can make a new one. What the sitter logged stays.</p>
      </Form>
    )
  }

  if (step === 'log') {
    return <LogBefore key="log" waterings={listBefore(everything)} onCancel={() => go('plan')} onSaved={finish} />
  }

  const notice = (
    <p ref={said} tabIndex={-1} role="status" className="font-semibold wrap-anywhere outline-none">
      {done}
    </p>
  )

  if (!trip) {
    return (
      <Sheet key="none" title="Going away" onLeave={onBack}>
        <div className="-mt-3">
          <p className="text-muted">
            Say which days you're away. Potluck lists what to water before you leave, and what needs someone's
            help.
          </p>
          {notice}
        </div>
        <SheetActions>
          <Button look="primary" onClick={() => go('days')}>
            Plan a trip
          </Button>
          <Button className="ml-auto" onClick={onBack}>
            {closeWords}
          </Button>
        </SheetActions>
      </Sheet>
    )
  }

  const waterings = listWaterings(everything)
  const before = waterings.filter(({ before }) => before)
  const away = waterings.filter(({ away }) => away.length > 0)
  const items = itemsByRoom(everything)
  const undated = listUndated(items)
  const fine = items.length - undated.length - waterings.length
  const treatments = everything.plants.filter(({ problems }) =>
    problems.some(({ next }) => next && next.on < trip.endsOn),
  ).length
  const left = today() > trip.startsOn

  const heading = 'flex items-baseline justify-between gap-3 text-lg leading-[1.15]'
  const count = (rows: unknown[]) => (
    <span className="font-sans text-[0.9375rem] font-normal text-muted">{rows.length}</span>
  )

  return (
    <Sheet key="plan" title={`Away ${spanWords(trip)}`} onLeave={onBack}>
      <div className="-mt-3">
        <p className="text-muted">
          {left ? "What's left changes as care is logged." : 'This is a forecast, and it changes as you log care.'}
        </p>
        {notice}
      </div>
      {!left && (
        <section>
          <h3 className={heading}>Water before you leave {before.length > 0 && count(before)}</h3>
          {before.length === 0 ? (
            <p className="mt-1 text-muted">Nothing. It's all fine until you go.</p>
          ) : (
            <ByRoom
              rows={before.map(({ item, before }) => ({
                item,
                words: before === 'EARLY' ? 'A little early, so it lasts longer' : 'Due by then',
              }))}
            />
          )}
        </section>
      )}
      <section>
        <h3 className={heading}>Needs water while you're away {away.length > 0 && count(away)}</h3>
        {away.length === 0 ? (
          <p className="mt-1 text-muted">Nothing. Everything with a date can wait until you're back.</p>
        ) : (
          <ByRoom rows={away.map(({ item, away }) => ({ item, words: awayWords(away) }))} />
        )}
      </section>
      {trip.sitterReady && <SitterLink trip={trip} onNotes={() => go('sitter')} onOff={() => go('unsit')} />}
      <div className="divide-y divide-line border-y border-line">
        {undated.length > 0 && (
          <Fold as="h3" title="Potluck can't tell" value={undated.length} open={false}>
            <ByRoom rows={undated} />
          </Fold>
        )}
        <p className="py-3 text-[0.9375rem] text-muted">
          {[
            fine > 0 && `${fine === 1 ? "1 more doesn't" : `${fine} more don't`} need water until you're back.`,
            treatments > 0 &&
              `${treatments === 1 ? '1 plant has' : `${treatments} plants have`} a pest or disease to treat before then.`,
            'This only covers water, not fertilizer or moss poles.',
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
      </div>
      <div className="flex flex-wrap gap-x-5">
        <Button look="quiet" onClick={() => go('days')}>
          Change days
        </Button>
        <Button look="quiet" onClick={() => go('cancel')}>
          Cancel this trip
        </Button>
      </div>
      <SheetActions>
        {leavingSoon(trip) && before.length > 0 && (
          <Button look="primary" onClick={() => go('log')}>
            Log watering
          </Button>
        )}
        <Button className="ml-auto" onClick={onBack}>
          {closeWords}
        </Button>
      </SheetActions>
    </Sheet>
  )
}

/** Where the plant sitter's link is made, sent and turned off. */
function SitterLink({ trip, onNotes, onOff }: { trip: Trip; onNotes: () => void; onOff: () => void }) {
  const [said, setSaid] = useState('')
  const { sitter } = trip
  const canShare = typeof navigator.share === 'function'

  async function send(link: string) {
    try {
      if (canShare) await navigator.share({ title: 'Plant sitting', url: link })
      else {
        await navigator.clipboard.writeText(link)
        setSaid('Link copied.')
      }
    } catch (err) {
      // They closed the share menu.
      if (err instanceof DOMException && err.name === 'AbortError') return
      setSaid("Couldn't do that. Press and hold the link instead.")
    }
  }

  return (
    <section>
      <h3 className="text-lg leading-[1.15]">Plant sitter</h3>
      {sitter ? (
        <>
          <p className="mt-1 text-muted">
            Anyone with this link can tick off this trip's watering, until the day you're back.
          </p>
          <a href={sitter.link} target="_blank" rel="noreferrer" className="mt-2 block text-[0.9375rem] break-all text-accent underline underline-offset-4">
            {sitter.link}
          </a>
          <p role="status" className="font-semibold">
            {said}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-5">
            <Button onClick={() => void send(sitter.link)}>{canShare ? 'Send link' : 'Copy link'}</Button>
            <Button look="quiet" onClick={onNotes}>
              {sitter.notes ? 'Change notes' : 'Add notes'}
            </Button>
            <Button look="quiet" onClick={onOff}>
              Turn off link
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 text-muted">Someone looking after them? Give them a link to tick things off, with no account.</p>
          <Button className="mt-2" onClick={onNotes}>
            Make a sitter link
          </Button>
        </>
      )}
    </section>
  )
}

/** The last round. Everything on the list starts ticked, like a room's own form. */
function LogBefore(props: {
  waterings: Watering[]
  onCancel: () => void
  onSaved: (message: string) => Promise<void>
}) {
  const { waterings, onCancel, onSaved } = props
  const [skipped, setSkipped] = useState<string[]>([])
  const seen = useRef<string[]>([])
  const ticked = waterings.filter(({ id }) => !skipped.includes(id))

  async function save() {
    if (ticked.length === 0) throw new ApiError('Tick at least one.')
    try {
      await api.logCare({
        to: ticked.map(({ item }) => target(item.of)),
        kinds: ['WATER'],
        on: today(),
        seen: seen.current,
      })
    } catch (err) {
      if (!(err instanceof ApiError && err.already)) throw err
      const ids = err.already.map(({ to }) => to)
      seen.current.push(...err.already.map(({ entry }) => entry.id))
      setSkipped((now) => [...now, ...ids])
      const names = ticked.filter(({ id }) => ids.includes(id)).map(({ item }) => item.short.name)
      throw new ApiError(
        `Someone already watered ${new Intl.ListFormat('en').format(names)} today, so ${names.length === 1 ? "it's" : "they're"} unticked now. Check, then save again.`,
      )
    }
    await onSaved(`${ticked.length} watered.`)
  }

  return (
    <Form
      title="What did you water?"
      submit={ticked.length > 0 ? `Save ${ticked.length} watered` : 'Save'}
      onCancel={onCancel}
      onSubmit={save}
    >
      <fieldset>
        <legend className="text-muted">Untick anything you skipped. It's logged for today.</legend>
        <div className="mt-1 grid gap-1">
          {waterings.map(({ id, item }) => (
            <Checkbox
              key={id}
              label={item.short.name}
              hint={[item.short.extra, item.room?.name].filter(Boolean).join('\u00a0· ')}
              name="items"
              value={id}
              checked={!skipped.includes(id)}
              onChange={(e) => setSkipped((now) => (e.target.checked ? now.filter((one) => one !== id) : [...now, id]))}
            />
          ))}
        </div>
      </fieldset>
    </Form>
  )
}
