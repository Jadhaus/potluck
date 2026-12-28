import type { CareEntry, Container, Plant } from '@potluck/shared'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { encode } from 'uqr'
import type { Everything } from './api'
import type { Subject } from './care'
import { WaterButton } from './Details'
import type { Saved } from './forms'
import { useMe } from './owners'
import { NextUp } from './schedule'
import { Sheet } from './Sheet'
import { canCheck, SoilAnswers } from './soil'
import { Button, Checkbox, GoRow, SelectField, SheetActions } from './ui'
import {
  fromMm,
  listPlants,
  nameAll,
  plantsIn,
  potDetails,
  recentWords,
  savedUnit,
  tellApartBelow,
  titleOf,
  today,
} from './words'

/** A tag goes by the pot's permanent id, so renaming, moving or replanting it changes nothing. */
const tagPath = /^\/t\/([^/]+)\/?$/
const tagLink = (potId: string) => `${window.location.origin}/t/${potId}`

/** The pot whose tag opened this page, if one did. */
export const scannedId = () => tagPath.exec(window.location.pathname)?.[1]

const onlyThisComputer = () => ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)

/** What a scan opens: what the pot needs, and one tap to log it. Opening it logs nothing. */
export function ScannedPot(props: {
  id: string
  everything: Everything
  onDone: (saved: Saved) => Promise<void>
  onWatered: (of: Subject, entry: CareEntry) => void
  onAlready: (of: Subject, entry: CareEntry) => void
  onLogCare: (pot: Container) => void
  onPast: Parameters<typeof NextUp>[0]['onPast']
  onSeason: () => void
  onDetails: (pot: Container) => void
  onMoveHere: (pot: Container) => void
  onAddPlant: (pot: Container) => void
  onClose: () => void
}) {
  const { id, everything, onDone, onAlready, onClose } = props
  const me = useMe()
  const pot = everything.containers.find((container) => container.id === id)
  const close = (
    <SheetActions>
      <Button className="ml-auto" onClick={onClose}>
        Close
      </Button>
    </SheetActions>
  )

  if (!pot) {
    return (
      <Sheet title="This tag's pot isn't here" onLeave={onClose}>
        <p>It was removed from Potluck, or the tag is from another home's Potluck.</p>
        <p>To use the pot again, add it and make it a new tag.</p>
        {close}
      </Sheet>
    )
  }

  const inside = plantsIn(pot.id, everything.plants)
  const { name, tie } = titleOf(pot.id, everything)
  const { next, lastWatering } = pot
  const wateredToday = lastWatering?.on === today()
  const about = [tie, pot.name && listPlants(inside), potDetails(pot, everything.plants)]
  return (
    <Sheet title={name} onLeave={onClose}>
      <p className="-mt-3 text-muted wrap-anywhere">{about.filter(Boolean).join('\u00a0· ')}</p>
      {inside.length === 0 ? (
        <>
          <p>Nothing is planted in it. Its tag will open whatever you put here next.</p>
          <div className="grid gap-3">
            {everything.plants.length > 0 && (
              <Button look="primary" onClick={() => props.onMoveHere(pot)}>
                Move a plant here
              </Button>
            )}
            <Button onClick={() => props.onAddPlant(pot)}>Add a new plant</Button>
          </div>
        </>
      ) : (
        <>
          {next && (
            <NextUp
              next={next}
              together={inside}
              forPot={false}
              season={everything.season}
              onSeason={props.onSeason}
              onPast={props.onPast}
            />
          )}
          <div className="flex flex-wrap gap-3">
            <WaterButton
              big
              of={{ pot }}
              words={next?.fertilizer === null ? 'Fresh water' : 'Water'}
              everything={everything}
              onDone={onDone}
              onWatered={props.onWatered}
              onAlready={onAlready}
            />
            {lastWatering && !wateredToday && (
              <p className="order-last -mt-1 w-full text-[0.9375rem] text-muted wrap-anywhere">
                {recentWords(lastWatering, me)}
              </p>
            )}
          </div>
          {next && next.fertilizer !== null && !wateredToday && canCheck(next.water, 'WATER', inside) && (
            <div>
              <h3 className="mb-2 text-lg leading-[1.15]">Or say how the soil was</h3>
              <SoilAnswers pot={pot} everything={everything} onDone={onDone} onAlready={onAlready} />
            </div>
          )}
        </>
      )}
      <div className="divide-y divide-line border-t border-line">
        {inside.length > 0 && <GoRow title="Other care" value="" onClick={() => props.onLogCare(pot)} />}
        <GoRow title="All details" value="" onClick={() => props.onDetails(pot)} />
      </div>
      {close}
    </Sheet>
  )
}

const quietZone = 4

/** Always black on white, in dark mode too, because some cameras can't read the reverse. */
function QrCode({ text, label, className }: { text: string; label?: string; className?: string }) {
  const { path, size } = useMemo(() => {
    // Q still reads with a quarter of it dirty or scratched.
    const { data, size } = encode(text, { ecc: 'Q', border: quietZone })
    const path = data
      .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
      .join('')
    return { path, size }
  }, [text])
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={className}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  )
}

const sizes = { S: 20, M: 30, L: 45 }
type Size = keyof typeof sizes
const sizeNames = { S: 'Small', M: 'Medium', L: 'Large' } satisfies Record<Size, string>
const across = (mm: number) => (savedUnit() === 'cm' ? `${mm / 10} cm` : `${fromMm(mm, 'in')} inches`)

const SizeField = ({ size, onSize }: { size: Size; onSize: (size: Size) => void }) => (
  <SelectField label="Size" optional={false} value={size} onChange={(e) => onSize(e.target.value as Size)}>
    {(Object.keys(sizes) as Size[]).map((key) => (
      <option key={key} value={key}>
        {sizeNames[key]}, {across(sizes[key])} wide
      </option>
    ))}
  </SelectField>
)

/** On paper only, where it takes the place of everything else (index.css). */
const Paper = ({ tags, size }: { tags: { id: string; name: string }[]; size: Size }) =>
  createPortal(
    <ul className="paper">
      {tags.map(({ id, name }) => (
        <li key={id} style={{ width: `${Math.max(sizes[size], 28)}mm` }}>
          <span className="paper-tag" style={{ width: `${sizes[size]}mm` }}>
            <QrCode text={tagLink(id)} />
          </span>
          {name}
        </li>
      ))}
    </ul>,
    document.body,
  )

const LocalOnly = () =>
  onlyThisComputer() && (
    <p className="font-semibold">
      Tags made here only open on this computer. Make them where you open Potluck on your phone.
    </p>
  )

const printHelp =
  "Print at full size, not “fit to page”. If nothing opens, use Potluck in this device's browser or on a computer."

/** Only what's needed of Web NFC, which Chrome on Android has and iPhones don't. */
interface NfcWriter {
  write(
    message: { records: { recordType: 'url'; data: string }[] },
    options: { signal: AbortSignal },
  ): Promise<void>
}
const nfc = () => (window as { NDEFReader?: new () => NfcWriter }).NDEFReader

/** One pot's tag, to print, or to put on an NFC sticker. */
export function PotTag(props: { pot: Container; everything: Everything; onBack: () => void }) {
  const { pot, everything, onBack } = props
  const name = nameAll(everything).pots.get(pot.id) ?? 'Pot'
  const link = tagLink(pot.id)
  const [size, setSize] = useState<Size>('M')
  const [note, setNote] = useState<{ message: string; wrong?: true }>()
  const [writing, setWriting] = useState(false)
  const stop = useRef<AbortController>(null)
  useEffect(() => () => stop.current?.abort(), [])
  const Writer = nfc()

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setNote({ message: 'Link copied.' })
    } catch {
      setNote({ message: "Couldn't copy it. Press and hold the link instead.", wrong: true })
    }
  }

  async function write(writer: NfcWriter) {
    const controller = new AbortController()
    stop.current = controller
    setWriting(true)
    setNote({ message: 'Hold the sticker against the back of your phone.' })
    try {
      await writer.write({ records: [{ recordType: 'url', data: link }] }, { signal: controller.signal })
      setNote({ message: 'Sticker written. Tap it with a phone to try it.' })
    } catch (err) {
      if (controller.signal.aborted) return setNote(undefined)
      const reason = err instanceof DOMException ? err.name : ''
      setNote({
        wrong: true,
        message:
          reason === 'NotAllowedError'
            ? "NFC isn't allowed for Potluck. Allow it in this site's settings, then try again."
            : reason === 'NotReadableError' || reason === 'NotSupportedError'
              ? 'NFC is off, or this phone has none. Turn it on in settings, then try again.'
              : "The sticker wasn't written. Hold it still and try again. It may be locked or too small.",
      })
    } finally {
      setWriting(false)
    }
  }

  return (
    <Sheet title="Pot tag" onLeave={onBack}>
      <p className="-mt-3 text-muted wrap-anywhere">{name}</p>
      <LocalOnly />
      <QrCode text={link} label={`QR code for ${name}`} className="size-44 justify-self-center rounded-control" />
      <p>
        Point a phone's camera at it to open this pot. It keeps working if you rename the pot, move it
        or plant something else in it.
      </p>
      <SizeField size={size} onSize={setSize} />
      <p className="-mt-2 text-[0.9375rem] text-muted">{printHelp}</p>
      <div className="grid gap-1 border-t border-line pt-4">
        <h3 className="text-lg leading-[1.15]">NFC sticker</h3>
        <p className="text-muted">
          {Writer
            ? 'Opens the pot with a tap of a phone. Writing replaces what the sticker had on it.'
            : "This browser can't write stickers. Chrome on Android can. On an iPhone, copy the link and write it with an NFC app, as a web address."}
        </p>
        <p className="text-[0.9375rem] wrap-anywhere select-all">{link}</p>
        <div className="mt-1 flex flex-wrap gap-3">
          {Writer && (
            <Button onClick={() => (writing ? stop.current?.abort() : void write(new Writer()))}>
              {writing ? 'Stop' : 'Write a sticker'}
            </Button>
          )}
          <Button onClick={() => void copy()}>Copy link</Button>
        </div>
        <p role="status" className={`font-semibold ${note?.wrong ? 'text-warning' : ''}`}>
          {note?.message}
        </p>
      </div>
      <SheetActions>
        <Button look="primary" onClick={() => window.print()}>
          Print
        </Button>
        <Button className="ml-auto" onClick={onBack}>
          Back
        </Button>
      </SheetActions>
      <Paper tags={[{ id: pot.id, name }]} size={size} />
    </Sheet>
  )
}

/** Short, because the room is in the heading. */
const namesIn = (pots: Container[], plants: Plant[]) =>
  tellApartBelow(
    pots.map((pot) => ({
      id: pot.id,
      name: pot.name ?? (listPlants(plantsIn(pot.id, plants)) || 'Empty pot'),
      hints: [potDetails({ ...pot, location: null }, plants)],
    })),
  )

/** Tags for many pots at once. */
export function PrintTags({ everything, onBack }: { everything: Everything; onBack: () => void }) {
  const { containers, plants, locations } = everything
  const [picked, setPicked] = useState(() => new Set(containers.map(({ id }) => id)))
  const [size, setSize] = useState<Size>('M')
  const names = nameAll(everything).pots
  const rooms = [...locations, { id: undefined, name: 'No room set' }]
    .map(({ id, name }) => {
      const pots = containers.filter(({ location }) => location?.id === id)
      return { name, pots, names: namesIn(pots, plants) }
    })
    .filter(({ pots }) => pots.length > 0)
  const tags = rooms.flatMap(({ pots }) =>
    pots.filter(({ id }) => picked.has(id)).map(({ id }) => ({ id, name: names.get(id) ?? 'Pot' })),
  )

  function tick(ids: string[], on: boolean) {
    setPicked((now) => new Set(on ? [...now, ...ids] : [...now].filter((id) => !ids.includes(id))))
  }

  return (
    <Sheet title="Pot tags" onLeave={onBack}>
      <LocalOnly />
      {containers.length === 0 ? (
        <p>Add a pot first. Then you can print a tag for it here.</p>
      ) : (
        <>
          <p>
            Stick one on each pot, and scan it with a phone's camera to see what the pot needs and log
            care. For an NFC sticker, open the pot's details and choose Tag.
          </p>
          <SizeField size={size} onSize={setSize} />
          <p className="-mt-2 text-[0.9375rem] text-muted">
            The names are only there to help you match them, outside the cut line. {printHelp}
          </p>
        </>
      )}
      {rooms.map(({ name, pots, names }) => {
        const ids = pots.map(({ id }) => id)
        const all = ids.every((id) => picked.has(id))
        return (
          <fieldset key={name} className="min-w-0">
            <legend className="sr-only">{name}</legend>
            <div className="flex min-h-11 items-center gap-3">
              <h3 aria-hidden className="min-w-0 flex-1 text-lg leading-[1.15] wrap-anywhere">
                {name}
              </h3>
              {ids.length > 1 && (
                <Button
                  look="quiet"
                  aria-label={`${all ? 'Untick' : 'Tick'} all: ${name}`}
                  onClick={() => tick(ids, !all)}
                >
                  {all ? 'Untick all' : 'Tick all'}
                </Button>
              )}
            </div>
            {ids.map((id) => (
              <Checkbox
                key={id}
                label={names.get(id)?.name ?? ''}
                hint={names.get(id)?.extra}
                checked={picked.has(id)}
                onChange={(e) => tick([id], e.target.checked)}
              />
            ))}
          </fieldset>
        )
      })}
      <SheetActions>
        {containers.length > 0 && (
          <Button look="primary" disabled={tags.length === 0} onClick={() => window.print()}>
            {tags.length === 0 ? 'Print' : tags.length === 1 ? 'Print 1 tag' : `Print ${tags.length} tags`}
          </Button>
        )}
        <Button className="ml-auto" onClick={onBack}>
          Back
        </Button>
      </SheetActions>
      <Paper tags={tags} size={size} />
    </Sheet>
  )
}
