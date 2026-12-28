import type { Person } from '@potluck/shared'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { api, signIn } from './api'
import { People } from './People'
import { Sprout } from './pictures'
import { Button, SignOut } from './ui'

const retryDelayMs = 2000

/** Who is signed in, above the app. Shows nothing on a Potluck with no sign-in. */
export function Account({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Person | null>(null)
  const [ended, setEnded] = useState(false)
  const [refused, setRefused] = useState<string>()
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    let stopped = false
    let retry: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      stopped = true
      clearTimeout(retry)
    }
    const onEnded = () => {
      stop()
      setEnded(true)
    }
    const onRefused = (event: Event) => {
      stop()
      setRefused((event as CustomEvent<string | undefined>).detail ?? "You aren't on this home's list.")
    }
    signIn.addEventListener('ended', onEnded)
    signIn.addEventListener('refused', onRefused)
    // The page can open before the server is ready, so keep trying.
    const attempt = (): Promise<unknown> =>
      api.me().then(
        (person) => !stopped && setMe(person),
        () => {
          if (!stopped) retry = setTimeout(attempt, retryDelayMs)
        },
      )
    void attempt()
    return () => {
      stop()
      signIn.removeEventListener('ended', onEnded)
      signIn.removeEventListener('refused', onRefused)
    }
  }, [])

  function close() {
    flushSync(() => setOpen(false))
    opener.current?.focus({ preventScroll: true })
  }

  if (refused) {
    return (
      <main className="mx-auto grid max-w-md justify-items-center gap-3 px-4 py-12 text-center">
        <Sprout />
        <h1 className="mt-4 text-[1.375rem] leading-[1.15]">You can't open this Potluck yet</h1>
        <p role="alert" className="wrap-anywhere">
          {refused}
        </p>
        <Button look="primary" onClick={() => location.reload()}>
          Try again
        </Button>
        <SignOut>Sign out and use another address</SignOut>
      </main>
    )
  }

  return (
    <>
      <header>
        {ended && (
          <div
            role="alert"
            className="mx-auto flex max-w-2xl flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-4"
          >
            <p className="flex-1 basis-56">
              <strong>Your sign-in has ended.</strong> Sign in again to keep going.
            </p>
            {/* Cloudflare Access asks for the sign-in when the page loads. */}
            <Button look="primary" onClick={() => location.reload()}>
              Sign in again
            </Button>
          </div>
        )}
        {me && (
          <div className="mx-auto -mb-5 flex max-w-2xl justify-end px-4 pt-2">
            <Button
              ref={opener}
              look="quiet"
              className="min-w-0 text-right wrap-anywhere"
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
            >
              Signed in as {me.name}
            </Button>
          </div>
        )}
      </header>
      {children}
      {me && open && <People me={me} onRenamed={setMe} onClose={close} />}
    </>
  )
}
