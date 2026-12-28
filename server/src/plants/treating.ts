interface Course {
  foundOn: Date
  everyDays: number
  times: number
  outcome: string | null
  /** Newest first. */
  treatments: { doneOn: Date }[]
}

const dayMs = 24 * 60 * 60 * 1000

/**
 * The follow-up a problem needs: the next treatment, counted from the last one or the day it was
 * found, or a look at whether it's gone once the planned ones are done. Null when it ended.
 */
export function nextForProblem({ foundOn, everyDays, times, outcome, treatments }: Course) {
  if (outcome) return null
  const [last] = treatments
  const on = last ? new Date(+last.doneOn + everyDays * dayMs) : foundOn
  return {
    job: treatments.length < times ? ('TREAT' as const) : ('CHECK' as const),
    on: on.toISOString().slice(0, 10),
  }
}
