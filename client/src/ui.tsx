import { useId, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { ApiError } from './api'

const field = 'min-h-11 w-full rounded-control border border-muted bg-card px-3 text-base'
export const card = 'rounded-card bg-card p-3.5'

const looks = {
  primary: 'rounded-control bg-action px-4 text-action-ink hover:bg-action-hover',
  secondary: 'rounded-control border border-muted bg-card px-4 hover:bg-soft',
  quiet: 'min-w-11 text-[0.9375rem] text-muted underline underline-offset-4 hover:text-ink',
}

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

export function TextField({ label, ...props }: { label: string } & ComponentProps<'input'>) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">
        {label}
      </label>
      <input id={id} className={field} {...props} />
    </div>
  )
}

export function SelectField({ label, ...props }: { label: string } & ComponentProps<'select'>) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">
        {label}
      </label>
      <div className="relative">
        <select id={id} className={`${field} appearance-none pr-10`} {...props} />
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
    </div>
  )
}

export function Checkbox({ label, ...props }: { label: string } & ComponentProps<'input'>) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" className="size-5" {...props} />
      {label}
    </label>
  )
}

/** A form that shows its own errors and can't be sent twice. */
export function Form(props: {
  title: string
  submit: string
  onSubmit: (data: FormData) => Promise<void>
  onCancel: () => void
  children: ReactNode
}) {
  const titleId = useId()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await props.onSubmit(data)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      aria-labelledby={titleId}
      onSubmit={submit}
      className={`grid gap-4 ${card}`}
    >
      <h2 id={titleId} className="text-[1.375rem] leading-[1.15]">
        {props.title}
      </h2>
      {props.children}
      {error && (
        <p role="alert" className="font-semibold text-warning">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <Button look="primary" type="submit" disabled={busy}>
          {props.submit}
        </Button>
        <Button onClick={props.onCancel}>Cancel</Button>
      </div>
    </form>
  )
}
