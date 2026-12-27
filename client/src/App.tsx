import { healthSchema } from '@potluck/shared'
import { useEffect, useState } from 'react'

type Status = 'checking' | 'connected' | 'no-database' | 'no-server'

const messages: Record<Status, string> = {
  checking: 'Checking the connection…',
  connected: 'The server and database are connected.',
  'no-database': "The server is running, but it can't reach the database.",
  'no-server': "Can't reach the server.",
}

const retryDelayMs = 2000

async function fetchStatus(signal: AbortSignal): Promise<Status> {
  try {
    const response = await fetch('/api/health', { signal })
    // A 503 still carries a health body. Anything else means no server.
    const health = healthSchema.parse(await response.json())
    return health.database === 'connected' ? 'connected' : 'no-database'
  } catch {
    return 'no-server'
  }
}

export function App() {
  const [status, setStatus] = useState<Status>('checking')

  useEffect(() => {
    const controller = new AbortController()
    let retry: ReturnType<typeof setTimeout> | undefined

    async function check() {
      const next = await fetchStatus(controller.signal)
      if (controller.signal.aborted) return
      setStatus(next)
      // The page can open before the server is ready, so keep trying.
      if (next !== 'connected') retry = setTimeout(check, retryDelayMs)
    }
    void check()

    return () => {
      controller.abort()
      clearTimeout(retry)
    }
  }, [])

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-6">
      <h1 className="text-4xl font-semibold tracking-tight">Potluck</h1>
      <p className="text-lg">Plant care for a shared home. Nothing is planted here yet.</p>
      <p role="status">{messages[status]}</p>
    </main>
  )
}
