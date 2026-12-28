import type { ScheduleKind } from '@potluck/shared'
import { useState } from 'react'
import { api, ApiError } from './api'
import { nameOf, target, type Subject } from './care'
import type { FormProps } from './forms'
import { Sheet } from './Sheet'
import { Button, SheetActions } from './ui'
import { dayWords, today } from './words'

const titles = {
  WATER: 'Not watering',
  FERTILIZE: 'Not fertilizing',
  CHANGE_WATER: 'Not changing the water for',
} satisfies Record<ScheduleKind, string>

function daysFromToday(days: number): string {
  const date = new Date(`${today()}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const waits = [
  { label: 'Ask again tomorrow', days: 1 },
  { label: 'Ask again in 3 days', days: 3 },
  { label: 'Ask again in a week', days: 7 },
]

/** Puts one job off. One tap on any answer saves it, and none of them logs care. */
export function Later(props: FormProps & { of: Subject; job: ScheduleKind }) {
  const { of, job, everything, onDone, onCancel } = props
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const name = nameOf(of, everything)

  async function save(until: string | null) {
    setBusy(true)
    setProblem(undefined)
    try {
      await api.postpone({ to: target(of), job, on: today(), until })
      await onDone({
        // It leaves the list, so go back to the top.
        id: 'title',
        message: until ? `${name} is back on ${dayWords(until)}.` : `${name} skipped this time.`,
      })
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Something went wrong. Try again.'
      setProblem(`Not saved. ${message}`)
      setBusy(false)
    }
  }

  return (
    <Sheet title={`${titles[job]} ${name} now?`} onLeave={() => !busy && onCancel()}>
      {job === 'WATER' && (
        <p className="text-muted">If the soil is still damp, leave it and check again in a few days.</p>
      )}
      <div className="grid justify-items-start gap-3">
        {waits.map(({ label, days }) => (
          <Button key={days} disabled={busy} onClick={() => void save(daysFromToday(days))}>
            {label}
          </Button>
        ))}
      </div>
      <div className="border-t border-line pt-4 pb-1">
        <Button disabled={busy} aria-describedby="skip-means" onClick={() => void save(null)}>
          Skip this time
        </Button>
        <p id="skip-means" className="mt-2 text-muted">
          The next date counts from today. It isn't logged as done.
        </p>
      </div>
      <SheetActions>
        {problem && (
          <p role="alert" className="w-full font-semibold text-warning">
            {problem}
          </p>
        )}
        <Button disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </SheetActions>
    </Sheet>
  )
}
