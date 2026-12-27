import { useId, useState, type ComponentProps, type FormEvent, type ReactNode } from 'react'
import { ApiError } from './api'

const field = 'min-h-11 w-full rounded-md border border-muted bg-white px-3 text-base'

export function Button({
  primary = false,
  className = '',
  ...props
}: ComponentProps<'button'> & { primary?: boolean }) {
  const look = primary
    ? 'bg-leaf text-white hover:bg-leaf-dark'
    : 'border border-muted bg-white hover:bg-page'
  return (
    <button
      type="button"
      className={`min-h-11 rounded-md px-3 font-medium disabled:opacity-60 ${look} ${className}`}
      {...props}
    />
  )
}

export function TextField({ label, ...props }: { label: string } & ComponentProps<'input'>) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium">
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
      <label htmlFor={id} className="mb-1 block font-medium">
        {label}
      </label>
      <select id={id} className={field} {...props} />
    </div>
  )
}

export function Checkbox({ label, ...props }: { label: string } & ComponentProps<'input'>) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" className="size-5 accent-leaf" {...props} />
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
      className="grid gap-4 rounded-lg border border-line bg-white p-4"
    >
      <h2 id={titleId} className="text-xl font-semibold">
        {props.title}
      </h2>
      {props.children}
      {error && (
        <p role="alert" className="font-medium text-red-800">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <Button primary type="submit" disabled={busy}>
          {props.submit}
        </Button>
        <Button onClick={props.onCancel}>Cancel</Button>
      </div>
    </form>
  )
}
