import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
  type MouseEvent,
} from 'react'
import { flushSync } from 'react-dom'
import { ApiError } from './api'
import { Icon } from './pictures'
import { Sheet } from './Sheet'

const field = 'min-h-11 w-full rounded-control border border-muted bg-card px-3 text-base aria-invalid:border-2 aria-invalid:border-warning'
export const card = 'rounded-card bg-card p-3.5'

/** The name opens a sheet, and so does a tap anywhere else on its row. */
export const wholeRow =
  "text-left outline-none after:absolute after:inset-0 after:rounded-control focus-visible:after:outline-2 focus-visible:after:outline-accent"

const looks = {
  primary: 'rounded-control bg-action px-4 text-action-ink hover:bg-action-hover',
  secondary: 'rounded-control border border-muted bg-card px-4 hover:bg-soft',
  danger: 'rounded-control border-2 border-warning bg-card px-4 text-warning hover:bg-soft',
  quiet: 'min-w-11 text-[0.9375rem] text-muted underline underline-offset-4 hover:text-ink',
}

/** A row that opens in place. `value` says what's inside, so many never need opening. */
export function Fold(props: {
  as: 'h2' | 'h3'
  title: string
  value?: ReactNode
  open?: boolean
  children: ReactNode
}) {
  const { as: Heading, title, value, open = false, children } = props
  return (
    <details open={open} className="group py-1.5">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control font-semibold [&::-webkit-details-marker]:hidden">
        <Heading className="flex min-w-0 flex-1 items-baseline justify-between gap-3 text-lg leading-[1.15]">
          {title}{' '}
          <span className="min-w-0 text-right font-sans text-[0.9375rem] font-normal wrap-anywhere text-muted">
            {value}
          </span>
        </Heading>
        <Icon of="more" className="size-5 shrink-0 rotate-90 text-muted group-open:-rotate-90" />
      </summary>
      <div className="pb-2">{children}</div>
    </details>
  )
}

/** The same row, for one that goes somewhere else. */
export const GoRow = (props: {
  title: string
  value: ReactNode
  onClick: (event: MouseEvent<HTMLElement>) => void
}) => (
  <div className="py-1.5">
    <button
      type="button"
      className="flex min-h-11 w-full items-center gap-2 rounded-control text-left"
      onClick={props.onClick}
    >
      <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
        <span className="font-display text-lg leading-[1.15] font-bold">{props.title}</span>{' '}
        <span className="min-w-0 text-right text-[0.9375rem] wrap-anywhere text-muted">
          {props.value}
        </span>
      </span>
      <Icon of="more" className="size-5 shrink-0 text-muted" />
    </button>
  </div>
)

export function Button({
  look = 'secondary',
  className = '',
  ...props
}: ComponentProps<'button'> & { look?: keyof typeof looks }) {
  return (
    <button
      type="button"
      className={`min-h-11 font-semibold disabled:opacity-60 ${looks[look]} ${className}`}
      {...props}
    />
  )
}

/** Round filters that narrow a list. They scroll sideways when there are too many to fit. */
export const Chips = ({ label, children }: { label: string; children: ReactNode }) => (
  <ul aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1">
    {children}
  </ul>
)
export const Chip = (props: { pressed: boolean; onClick: () => void; children: ReactNode }) => (
  <li className="shrink-0">
    <button
      type="button"
      aria-pressed={props.pressed}
      className={`min-h-11 rounded-full px-4 text-[0.9375rem] font-semibold ${
        props.pressed ? 'bg-action text-action-ink' : 'bg-card hover:bg-soft'
      }`}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  </li>
)

/** Cloudflare Access answers this address itself, on every site it guards. */
export const SignOut = ({ children }: { children: ReactNode }) => (
  <a href="/cdn-cgi/access/logout" className={`inline-flex min-h-11 items-center font-semibold ${looks.quiet}`}>
    {children}
  </a>
)

const Problem = createContext<{ message: string; field?: string } | undefined>(undefined)

/** A label, its control, and what's wrong with it if the server refused it. */
function Field(props: {
  label: string
  optional: boolean
  hint?: string
  name?: string
  children: (control: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode
}) {
  const id = useId()
  const problem = useContext(Problem)
  const wrong = props.name !== undefined && problem?.field === props.name
  const about = [props.hint && `${id}-hint`, wrong && `${id}-problem`].filter(Boolean).join(' ')
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">
        {props.label}
        {props.optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      {props.children({
        id,
        ...(wrong && { 'aria-invalid': true }),
        ...(about && { 'aria-describedby': about }),
      })}
      {props.hint && (
        <p id={`${id}-hint`} className="mt-1 text-[0.9375rem] wrap-anywhere text-muted">
          {props.hint}
        </p>
      )}
      {wrong && (
        <p id={`${id}-problem`} className="mt-1 font-semibold text-warning">
          {problem.message}
        </p>
      )}
    </div>
  )
}

/** Anything not required says so. For "one of these two", say that nearby and pass false. */
interface Labelled {
  label: string
  optional?: boolean
  /** One short line under the control, for what the label can't say. */
  hint?: string
}

export function TextField(all: Labelled & ComponentProps<'input'>) {
  const { label, optional = !all.required, hint, ...props } = all
  return (
    <Field label={label} optional={optional} hint={hint} name={props.name}>
      {(control) => <input {...control} className={field} {...props} />}
    </Field>
  )
}

export function TextArea(all: Labelled & ComponentProps<'textarea'>) {
  const { label, optional = !all.required, hint, ...props } = all
  return (
    <Field label={label} optional={optional} hint={hint} name={props.name}>
      {(control) => <textarea {...control} rows={4} className={`${field} py-2`} {...props} />}
    </Field>
  )
}

export function SelectField(all: Labelled & ComponentProps<'select'>) {
  const { label, optional = !all.required, hint, ...props } = all
  return (
    <Field label={label} optional={optional} hint={hint} name={props.name}>
      {(control) => (
        <div className="relative">
          <select {...control} className={`${field} appearance-none pr-10`} {...props} />
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-muted"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </div>
      )}
    </Field>
  )
}

export function Checkbox({
  label,
  hint,
  ...props
}: { label: string; hint?: string } & ComponentProps<'input'>) {
  const id = useId()
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input
        type="checkbox"
        className="size-5 shrink-0"
        aria-labelledby={id}
        aria-describedby={hint && `${id}-hint`}
        {...props}
      />
      <span className="min-w-0 wrap-anywhere">
        <span id={id}>{label}</span>
        {hint && (
          <span id={`${id}-hint`} className="block text-[0.9375rem] text-muted">
            {hint}
          </span>
        )}
      </span>
    </label>
  )
}

/** One of several choices with the same `name`. */
export const Radio = (props: ComponentProps<typeof Checkbox>) => <Checkbox {...props} type="radio" />

/** Fields most people can skip. Still sent with the form while closed. */
export function MoreDetails({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control font-semibold [&::-webkit-details-marker]:hidden">
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="size-5 text-muted group-open:rotate-90"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m9 6 6 6-6 6" />
        </svg>
        More details
      </summary>
      <div className="mt-2 grid gap-4">{children}</div>
    </details>
  )
}

const contents = (form: HTMLFormElement) =>
  JSON.stringify([...new FormData(form)].filter(([, value]) => value !== ''))

/** A form in a sheet. It shows its own errors, can't be sent twice, and asks before losing work. */
export function Form(props: {
  title: string
  submit: string
  /** For deleting: marks the button, and names the way out. */
  danger?: boolean
  cancel?: string
  onSubmit: (data: FormData) => Promise<void>
  onCancel: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLFormElement>(null)
  const untouched = useRef('')
  const wasOn = useRef<Element>(null)
  const [problem, setProblem] = useState<{ message: string; field?: string }>()
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)

  const changed = () => ref.current !== null && contents(ref.current) !== untouched.current

  useEffect(() => {
    if (ref.current) untouched.current = contents(ref.current)
    // Reloading or closing the page would lose it too.
    const warn = (event: BeforeUnloadEvent) => {
      if (changed()) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  useEffect(() => {
    const control = problem?.field && ref.current?.elements.namedItem(problem.field)
    if (!(control instanceof HTMLElement)) return
    // It can't get the focus while it's folded away.
    const folded = control.closest('details')
    if (folded) folded.open = true
    control.focus()
  }, [problem])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setBusy(true)
    setAsking(false)
    setProblem(undefined)
    try {
      await props.onSubmit(new FormData(form))
    } catch (err) {
      const { message, field } =
        err instanceof ApiError ? err : new ApiError('Something went wrong. Try again.')
      // Only point to a field this form has. Anything else goes above the buttons.
      setProblem({ message, field: field && form.elements.namedItem(field) ? field : undefined })
    } finally {
      setBusy(false)
    }
  }

  function leave() {
    if (busy) return
    // Escape on the question itself goes back to the form.
    if (asking) stay()
    else if (changed()) {
      wasOn.current = document.activeElement
      setAsking(true)
    } else props.onCancel()
  }

  function stay() {
    flushSync(() => setAsking(false))
    const field = wasOn.current?.isConnected ? wasOn.current : null
    const back = field ?? ref.current?.querySelector('[type=submit]')
    if (back instanceof HTMLElement) back.focus()
  }

  return (
    <Sheet title={props.title} onLeave={leave}>
      <form
        ref={ref}
        onSubmit={submit}
        onChange={() => {
          setProblem(undefined)
          setAsking(false)
        }}
        className="grid gap-4"
      >
        <Problem value={problem}>{props.children}</Problem>
        <SheetActions>
          {problem && !problem.field && (
            <p role="alert" className="w-full font-semibold text-warning">
              {problem.message}
            </p>
          )}
          {asking ? (
            <div role="group" aria-labelledby="leaving" className="flex w-full flex-wrap gap-3">
              <p id="leaving" className="w-full">
                <strong>Leave without saving?</strong> What you entered will be lost.
              </p>
              {/* React would reuse the submit button, so these need keys of their own. */}
              <Button key="stay" look="primary" autoFocus onClick={stay}>
                Keep editing
              </Button>
              <Button key="leave" onClick={props.onCancel}>
                Leave without saving
              </Button>
            </div>
          ) : (
            <>
              <Button
                key="submit"
                look={props.danger ? 'danger' : 'primary'}
                type="submit"
                disabled={busy}
              >
                {props.submit}
              </Button>
              <Button key="cancel" disabled={busy} onClick={leave}>
                {props.cancel ?? 'Cancel'}
              </Button>
            </>
          )}
        </SheetActions>
      </form>
    </Sheet>
  )
}

/** Stays in reach at the bottom of a sheet, however long it is. */
export const SheetActions = ({ children }: { children: ReactNode }) => (
  <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-3 border-t border-line bg-card px-4 py-3">
    {children}
  </div>
)
