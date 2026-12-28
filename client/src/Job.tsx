import type { CareEntry, JobKind } from '@potluck/shared'
import { useState } from 'react'
import { api, ApiError, type Everything } from './api'
import { target, type Subject } from './care'
import type { Saved } from './forms'
import { useOwnerWords } from './owners'
import { Icon } from './pictures'
import { taskWords, whyThen } from './schedule'
import { Sheet } from './Sheet'
import { canCheck, SoilAnswers } from './soil'
import { doneWords, isCheck, itemFacts, togetherIn, type Task } from './Today'
import { Button, Fold, SheetActions } from './ui'
import { capital, nearDay, titleOf, today } from './words'

const jobNames = {
  WATER: 'water',
  FERTILIZE: 'fertilizer',
  CHANGE_WATER: 'fresh water',
  WET_POLE: 'wetting the pole',
  TIE_IN: 'tying in',
  EXTEND_POLE: 'extending the pole',
} satisfies Record<JobKind, string>

function daysFromToday(days: number): string {
  const date = new Date(`${today()}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const waits = [
  { label: 'Tomorrow', days: 1 },
  { label: 'In 3 days', days: 3 },
  { label: 'In a week', days: 7 },
]

/** What to do for one pot today and why, with one tap to log it, put it off or skip it. */
export function JobSheet(props: {
  /** All for the same pot or plant. */
  tasks: [Task, ...Task[]]
  everything: Everything
  onTick: (task: Task) => void
  onDetails: () => void
  onAlready: (of: Subject, entry: CareEntry) => void
  onDone: (saved: Saved) => Promise<void>
  onCancel: () => void
}) {
  const { tasks, everything, onTick, onDetails, onAlready, onDone, onCancel } = props
  const { item } = tasks[0]
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const ownerWords = useOwnerWords()
  const title = titleOf(item.id, everything)
  const facts = [title.tie, ...itemFacts(item, everything), ownerWords(togetherIn(item, everything))].filter(Boolean)

  /** Putting it off or skipping it never logs care. */
  async function wait(job: JobKind, until: string | null) {
    setBusy(true)
    setProblem(undefined)
    try {
      await api.postpone({ to: target(item.of), job, on: today(), until })
      await onDone({
        // It leaves the list, so go back to the top.
        id: 'title',
        message: until
          ? `${item.name} is back on ${nearDay(until)}.`
          : `${item.name} skipped this time.`,
      })
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Try again.'
      setProblem(`Not saved. ${message}`)
      setBusy(false)
    }
  }

  return (
    <Sheet title={item.short.name} onLeave={() => !busy && onCancel()}>
      {facts.length > 0 && (
        <p className="-mt-3 text-[0.9375rem] text-muted wrap-anywhere">{facts.join('\u00a0· ')}</p>
      )}
      {tasks.map((task) => {
        const { key, job, due } = task
        const together = togetherIn(item, everything)
        const { verb, more } = taskWords(due, job, together)
        const asksSoil = 'pot' in item.of && canCheck(due, job, together)
        const notNow = (
          <>
            <div className="grid grid-cols-3 gap-2">
              {waits.map(({ label, days }) => (
                <Button key={days} disabled={busy} onClick={() => void wait(job, daysFromToday(days))}>
                  {label}
                </Button>
              ))}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3">
              <Button
                look="quiet"
                disabled={busy}
                aria-describedby={`${key}-skip`}
                onClick={() => void wait(job, null)}
              >
                Skip this time
              </Button>
              <span id={`${key}-skip`} className="text-[0.9375rem] text-muted">
                It isn't logged as done.
              </span>
            </div>
          </>
        )
        return (
          <section
            key={key}
            aria-label={capital(jobNames[job])}
            className="grid gap-4 not-first-of-type:border-t not-first-of-type:border-line not-first-of-type:pt-4"
          >
            <p className="wrap-anywhere">
              <span className="block text-lg font-semibold">{`${verb}${more}`}</span>
              <span className="block text-muted">{whyThen(due, job, together, 'pot' in item.of ? item.of.pot.pole : null)}</span>
            </p>
            {!asksSoil && !isCheck(task) && (
              <Button look="primary" disabled={busy} onClick={() => onTick(task)}>
                {capital(doneWords[job])}
              </Button>
            )}
            {asksSoil && 'pot' in item.of && (
              <div>
                <h3 className="mb-2 text-lg leading-[1.15]">How's the soil?</h3>
                <SoilAnswers {...{ pot: item.of.pot, everything, onDone, onAlready }} />
                {!isCheck(task) && (
                  <Button className="mt-2 w-full" disabled={busy} onClick={() => onTick(task)}>
                    Watered, didn't check
                  </Button>
                )}
              </div>
            )}
            <div role="group" aria-label={`Not now: ${jobNames[job]}`}>
              {/* "Still damp" is the usual reason, so the rest can wait behind it. */}
              {asksSoil ? (
                <Fold as="h3" title="Not now? Ask again">
                  {notNow}
                </Fold>
              ) : (
                <>
                  <h3 className="mb-2 text-lg leading-[1.15]">Not now? Ask again</h3>
                  {notNow}
                </>
              )}
            </div>
          </section>
        )
      })}
      <button
        type="button"
        disabled={busy}
        className="flex min-h-12 items-center justify-between border-t border-line pt-2 text-left font-semibold"
        onClick={onDetails}
      >
        All details
        <Icon of="more" className="size-5 text-muted" />
      </button>
      <SheetActions>
        {problem && (
          <p role="alert" className="w-full font-semibold text-warning">
            {problem}
          </p>
        )}
        <Button disabled={busy} onClick={onCancel}>
          Close
        </Button>
      </SheetActions>
    </Sheet>
  )
}
