import type { CareEntry, Container, Due, JobKind, Plant, SoilFeel } from '@potluck/shared'
import { useState } from 'react'
import { api, ApiError, type Everything } from './api'
import type { Subject } from './care'
import type { Saved } from './forms'
import { Sheet } from './Sheet'
import { Button, SheetActions } from './ui'
import { nearDay, every, nameAll, today } from './words'

/** Whether an answer can change this date: a pot's, from the care guide and not someone's own. */
export const canCheck = (due: Due, job: JobKind, together: Plant[]): boolean =>
  job === 'WATER' &&
  due.on !== null &&
  together.find(({ id }) => id === due.plantId)?.follows.WATER === 'GUIDE'

/** `then` is what choosing it says you did, so nobody has to log the watering as well. */
const answers: { soil: SoilFeel; label: string; then: string }[] = [
  { soil: 'DAMP', label: 'Still damp', then: 'Ask me later' },
  { soil: 'RIGHT', label: 'Just right', then: 'I watered it' },
  { soil: 'DRY', label: 'Bone dry', then: 'I watered it' },
]

interface AnswerProps {
  pot: Container
  everything: Everything
  onDone: (saved: Saved) => Promise<void>
  onAlready: (of: Subject, entry: CareEntry) => void
}

/** One tap says how the soil was. Unless it was damp, that tap logs the watering too. */
export function SoilAnswers({ pot, everything, onDone, onAlready }: AnswerProps) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const name = nameAll(everything).pots.get(pot.id) ?? 'Pot'

  async function answer(soil: SoilFeel) {
    setBusy(true)
    setProblem(undefined)
    try {
      const { step, askOn } = await api.checkSoil(pot.id, { soil, on: today() })
      const what =
        soil !== 'DAMP'
          ? `${name} watered.`
          : askOn
            ? `${name}: check again on ${nearDay(askOn)}.`
            : `${name} isn't due yet, so its date stays.`
      const next = step > 0 ? ' Longer waits from now on.' : step < 0 ? ' Shorter waits from now on.' : ''
      // It may leave the list, so go back to the top.
      await onDone({ id: 'title', message: what + next })
    } catch (err) {
      const already = err instanceof ApiError && err.already?.[0]
      if (already) return onAlready({ pot }, already.entry)
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Try again.'
      setProblem(`Not saved. ${message}`)
      setBusy(false)
    }
  }

  return (
    <div role="group" aria-label="How's the soil?">
      <div className="grid grid-cols-3 gap-2">
        {answers.map(({ soil, label, then }) => (
          <Button
            key={soil}
            className="px-1! py-2 leading-[1.25]"
            disabled={busy}
            onClick={() => void answer(soil)}
          >
            {label}{' '}
            <span className="block text-[0.9375rem] font-normal text-muted">{then}</span>
          </Button>
        ))}
      </div>
      {problem && (
        <p role="alert" className="mt-2 font-semibold text-warning">
          {problem}
        </p>
      )}
    </div>
  )
}

/** "Waits 20% longer", or nothing when the soil checks changed nothing. */
export function learnedWords(plant: Plant | undefined): string {
  const learned = plant?.fit?.learned ?? 0
  return learned === 0 ? '' : `Waits ${Math.abs(learned) * 10}% ${learned > 0 ? 'longer' : 'shorter'}`
}

/** Checking a pot at any time, and what its earlier checks changed. */
export function SoilSheet(
  props: AnswerProps & { due: Extract<Due, { on: string }>; plant: Plant; onBack: () => void },
) {
  const { pot, due, plant, everything, onDone, onBack } = props
  /** Keeping it goes back to the button that asked, which needs the focus again. */
  const [asking, setAsking] = useState<boolean | 'KEPT'>(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const learned = plant.fit?.learned ?? 0
  const now = plant.schedule.WATER
  const watered = due.last >= today()

  async function startOver() {
    setBusy(true)
    setProblem(undefined)
    try {
      await api.startOver(pot.id)
      await onDone({ id: pot.id, message: 'Its soil checks start over.' })
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Try again.'
      setProblem(`Not saved. ${message}`)
      setBusy(false)
    }
  }

  return (
    <Sheet title="How's the soil?" onLeave={() => !busy && onBack()}>
      <p className="-mt-3 text-muted wrap-anywhere">{nameAll(everything).pots.get(pot.id)}</p>
      {watered ? <p>It was just watered, so there's nothing to check yet.</p> : <SoilAnswers {...props} />}
      <div className="grid gap-1 border-t border-line pt-4">
        <h3 className="text-lg leading-[1.15]">What it learned</h3>
        {learned === 0 || !now ? (
          <p className="text-muted">
            Nothing yet. Damp on its day makes the waits longer, and bone dry by then makes them
            shorter.
          </p>
        ) : (
          <>
            <p>
              {learned > 0 ? 'This pot stays damp for longer' : 'This pot dries out sooner'} than
              expected.
            </p>
            <p className="text-muted">
              {learnedWords(plant)}: about {every(now.days)}
              {now.winterDays && `, ${now.winterDays} in winter`}. New soil, another pot or another
              spot starts this over.
            </p>
            {asking === true ? (
              <div role="group" aria-labelledby="start-over" className="mt-2 flex flex-wrap gap-3">
                <p id="start-over" className="w-full">
                  <strong>Forget what it learned?</strong> This can't be undone.
                </p>
                <Button key="keep" autoFocus disabled={busy} onClick={() => setAsking('KEPT')}>
                  Keep it
                </Button>
                <Button key="over" look="danger" disabled={busy} onClick={() => void startOver()}>
                  Start over
                </Button>
              </div>
            ) : (
              <Button
                key="ask"
                look="quiet"
                className="justify-self-start"
                autoFocus={asking === 'KEPT'}
                onClick={() => setAsking(true)}
              >
                Start over
              </Button>
            )}
          </>
        )}
        {problem && (
          <p role="alert" className="font-semibold text-warning">
            {problem}
          </p>
        )}
      </div>
      <SheetActions>
        <Button disabled={busy} onClick={onBack}>
          Back
        </Button>
      </SheetActions>
    </Sheet>
  )
}
